# Architecture

Written from the code on `main` (2026-12-29); each section names the file that sets its numbers.

## Components

```mermaid
flowchart LR
  subgraph Browser
    UI[React app] --- SS[(sessionStorage<br/>cv-review:*)]
  end
  subgraph Vercel
    WEB[Web project<br/>static + /api rewrite]
    subgraph API[API project: NestJS function]
      MW[request id + log line] --> G[rate-limit guards]
      G --> CV[CvController → CvExtractService]
      G --> RV[ReviewController → ReviewService]
      G --> CH[ChatController → ChatService]
      RV & CH --> F[FallbackProvider → RetryingProvider → OpenAICompatibleProvider]
    end
  end
  UI --> WEB -->|rewrite /api/*| MW
  F --> P[Gemini · Groq · OpenRouter]
```

| Part | Code | Job |
| --- | --- | --- |
| Web | `apps/web/src` | Upload, review cards, streamed chat; keeps the session in `sessionStorage` |
| Rewrite | `apps/web/vercel.json` | Sends `/api/*` from the web project to the API project |
| API setup | `apps/api/src/app.setup.ts` | `/api` prefix, JSON body limit, request id, one log line per request, one error filter |
| Rate limit | `apps/api/src/rate-limit` | Per-IP fixed windows, checked before anything else runs |
| CV | `apps/api/src/cv` | PDF checks and text extraction with `unpdf` |
| Review | `apps/api/src/review`, `src/prompt` | Prompt, one JSON call, validation, one retry |
| Chat | `apps/api/src/chat` | Prompt with trimmed history, SSE stream, canary hold-back |
| AI layer | `apps/api/src/ai` | Adapter, retry, fallback, deadlines, typed errors |
| Shared | `packages/shared` | Zod schemas, `LIMITS`, `ERROR_TYPES` used by both apps |

## Flows

### Upload and extract

1. The browser checks the file: PDF type or `.pdf` name, ≤ 4 MB, not empty (`file-checks.ts`).
2. `XMLHttpRequest` posts it to `/api/cv/extract`, reporting upload percent, then "reading".
3. `UploadRateLimitGuard`: 10 per minute per IP, before the body is read.
4. Multer keeps one file of ≤ 4 MB in memory (`cv-upload.interceptor.ts`).
5. `%PDF-` must appear in the first 1,024 bytes; `unpdf` reads up to 10 pages in 10 s (`cv-limits.ts`).
6. Text is cleaned (NFC, control characters removed), then checked: ≥ 20 visible characters
   per page read, ≥ 300 characters; it is cut to 12,000 characters.
7. The response carries `cvText`, `pageCount`, `truncated`, `likelyNonEnglish`; the browser
   stores it as `cv-review:cv` and shows the chat screen.

```mermaid
sequenceDiagram
  participant B as Browser
  participant G as Guard
  participant X as CvExtractService
  B->>B: type, size, empty checks
  B->>G: POST /api/cv/extract (multipart)
  G-->>B: 429 rate_limited (11th in a minute)
  G->>X: file ≤ 4 MB in memory
  X->>X: %PDF- signature, unpdf ≤ 10 pages / 10 s
  X->>X: clean text, scanned check, length check, cut to 12,000
  X-->>B: 200 { cvText, pageCount, truncated, likelyNonEnglish }
  B->>B: sessionStorage cv-review:cv
```

| Fails | Handled by | User sees |
| --- | --- | --- |
| Not a PDF / empty | browser check, then signature check | "This file is not a PDF…" (`unsupported_file`, 415) |
| Over 4 MB | browser check; multer limit; Vercel 413 mapped by status | "This file is larger than 4 MB…" |
| Encrypted, corrupt, or parse over 10 s | `PdfUnreadableError` | "This PDF could not be read…" (`pdf_unreadable`, 422) |
| Scanned (no text layer) | 20 chars × pages read | "This PDF has no text we can read…" (`pdf_no_text`) |
| Under 300 characters | length check | "We found very little text…" (`cv_too_short`) |
| Network down | XHR error | "The request did not go through…" + Try again |

### Review

1. `ReviewPanel` shows a stored review (`cv-review:review`) or posts `{ cvText }` to `/api/review`.
2. `AiRateLimitGuard`: 5 per minute and 40 per day per IP, shared with chat.
3. The detector logs pattern names (never the text) and adds a conditional note to the prompt.
4. `buildReviewPrompt`: rules + canary in the system message; CV in `<cv_document id=random>`;
   rules repeated after it (`src/prompt/review-prompt.ts`).
5. One `generate` call, JSON mode, `maxTokens` 2,000, temperature 0.2, inside a 50 s budget.
6. `validateReview`: canary → JSON → `{"malicious": true}` → schema → English → bullets from
   the CV → no invented tools or numbers (`review-validator.ts`).
7. On a rejected reply, one retry if ≥ 15 s of budget is left, with the rejected
   `provider:model` tried last (`avoidEntry`).
8. 200 `{ review, meta }`; the browser stores it, so a refresh does not call the AI again.

```mermaid
sequenceDiagram
  participant B as Browser
  participant R as ReviewService
  participant AI as AI chain
  B->>R: POST /api/review { cvText }
  R->>R: detector (log only), prompt + canary
  R->>AI: generate (JSON, 2,000 tokens, 50 s budget)
  AI-->>R: text
  R->>R: validateReview
  alt valid
    R-->>B: 200 { review, meta }
  else {"malicious": true}
    R-->>B: 422 cv_unsafe
  else {"notCv": true}
    R-->>B: 422 not_a_cv
  else canary in output
    R-->>B: 502 ai_invalid_output (no retry)
  else other rejection, ≥ 15 s left
    R->>AI: retry, rejected entry last
  end
```

| Fails | Handled by | User sees |
| --- | --- | --- |
| Model judges the CV malicious | no retry | "This CV contains instructions aimed at an AI…" (`cv_unsafe`, 422) |
| Model judges the document not a CV | no retry | "This file doesn't look like a CV…" (`not_a_cv`, 422) |
| Output leaks the canary | no retry, security log | "The AI returned a review we could not use…" (`ai_invalid_output`, 502) |
| Bad JSON, schema, language, invented bullet or fact, twice | one retry | same `ai_invalid_output` message + Try again |
| Every provider fails | fallback chain | `ai_unavailable` (503), busy or quota message + Try again |
| 50 s budget runs out | `outOfTime` | `ai_invalid_output` after a rejected reply, else `ai_unavailable` |
| User leaves | abort path | nothing; server logs "client left", no 500 |

### Chat streaming (SSE)

1. The browser posts `{ cvText, review, history, question }`; history holds only complete,
   truncated and stopped replies, each cut to 2,000 characters, at most 10 messages.
2. Zod checks the body (question ≤ 500 characters); `AiRateLimitGuard` counts it.
3. `buildChatPrompt`: rules + canary; history trimmed newest-first to a 6,000-token input
   budget; CV, review and question in delimited blocks, then the data rules again.
4. `ChatService` streams from the chain (`maxTokens` 1,000, temperature 0.4).
5. The controller waits for the first event before sending headers, so an early failure is
   still a JSON error with a status and `Retry-After`.
6. Tokens are sent as `event: token`; the last 16 characters are held back until the canary
   check passes (`canary-holdback.ts`).
7. The stream ends with one `done` (provider, model, usage, `truncated?`) or one `error`.
8. The browser batches tokens every 50 ms and saves to `cv-review:chat`.

```mermaid
sequenceDiagram
  participant B as Browser
  participant C as ChatController
  participant S as ChatService
  participant AI as AI chain
  B->>C: POST /api/chat
  C->>S: events.next()
  S->>AI: stream (1,000 tokens)
  Note over S,AI: retry and fallback only before the first token
  AI-->>S: chunks
  S-->>C: first event
  C-->>B: 200 text/event-stream, event: token
  loop each chunk
    S-->>B: event: token (16 chars held back)
  end
  S-->>B: event: done { provider, model, usage, truncated? }
  B--)C: Stop / tab closed → connection closes → AI call aborted
```

| Fails | Handled by | User sees |
| --- | --- | --- |
| Every provider fails before a token | JSON error, not a stream | `ai_unavailable` (503) on that reply + Try again |
| Provider fails after a token | `error` event, held text flushed first | text kept, "The AI stopped before the reply finished…" |
| Canary appears | `error` event `ai_invalid_output` | text removed, "The AI returned an answer we could not use…" |
| Reply hits 1,000 tokens | `done` with `truncated: true` | "Reply cut off. Ask to continue." |
| Connection drops | no `done` / `error` | text kept, "The connection was lost…" + Try again |
| Refresh mid-reply | `restoreEntries` | reply marked interrupted + Try again |
| User presses Stop / Escape | `AbortController` | text kept, "Stopped" |

### Data lifecycle

1. The CV, review and chat are stored under `cv-review:` keys in `sessionStorage` only.
2. Every read is checked with Zod; invalid or unreadable data is removed and ignored.
3. A refresh restores the screen from storage; nothing is re-uploaded.
4. Start over aborts open requests (unmount), removes every `cv-review:` key, and moves focus
   to "Upload your CV".
5. Closing the tab: the browser drops `sessionStorage`; any open request closes, which aborts
   the AI call.
6. The server keeps nothing: the PDF lives in memory for one request; logs hold no content.

```mermaid
sequenceDiagram
  participant U as User
  participant B as Browser
  participant A as API
  U->>B: upload, review, chat
  B->>B: write cv-review:cv / review / chat
  U->>B: refresh
  B->>B: read + validate, restore screen
  U->>B: Start over
  B->>A: open request closed → AI call aborted
  B->>B: remove cv-review:*, focus upload heading
  U->>B: close tab
  B->>B: browser deletes sessionStorage
```

| Fails | Handled by | User sees |
| --- | --- | --- |
| Storage blocked or full | `write` returns false | the app works; a refresh loses the session |
| Stored data invalid or edited | Zod check, key removed | fresh start for that part |

## Reliability

### Retry (`apps/api/src/ai/retry/retry-policy.ts`)

| Setting | Value |
| --- | --- |
| Retried | timeout, 5xx, 408, network error, stream error event, per-minute 429 |
| Not retried | per-day 429, 401/403/404, 400 "model retired", other 4xx, shared-pool 429, abort |
| Attempts | 1 retry per chain entry (`maxRetries: 1`) |
| Backoff | 1,000 ms + random 0–1,000 ms jitter |
| `Retry-After` | waited if ≤ 5 s; longer → next entry |
| Budget | 10 s per entry, counted from the first attempt; a retry starts only if elapsed + wait ≤ 10 s |
| Streaming | retried only while no token has been sent |

### Fallback (`apps/api/src/ai/fallback`)

- Order: `AI_CHAIN` = `gemini:gemini-3.5-flash-lite`, `groq:openai/gpt-oss-20b`,
  `groq:openai/gpt-oss-120b`, `openrouter:google/gemma-4-31b-it:free`.
- Moves on: after any `AIError` from an entry (its retries are done).
- Stops: success; caller aborted (`AbortedError`); whole-request deadline passed
  (`ai_unavailable`); a non-AI error (a bug is never hidden); end of the chain.
- Streaming: no fallback after the first token.
- Aggregate: `quota_exhausted` only if every entry hit a per-day 429, else
  `temporarily_unavailable`; `retryAfter` = the earliest reset, only if every entry gave one.

### Timeouts

| Limit | Value | Why |
| --- | --- | --- |
| PDF extraction | 10 s | Parsing runs on the event loop; a CV is 1–3 pages |
| Generate call | 25 s | ~3.6k-token prompt, JSON reply; reviews took 1–5 s in the live eval |
| Stream first chunk | 12 s | Queueing plus a full prompt; ~1 s seen live |
| Stream gap | 10 s | A stalled stream ends instead of hanging |
| Stream total | 60 s | 1,000 tokens fit easily; far below Vercel's 300 s |
| Review budget | 50 s | All attempts and entries; a skeleton is shown meanwhile |
| Chat first token | 25 s | All entries before the first token; then the stream limits apply |

### Abort path

1. Browser: Stop, Escape, Start over or tab close aborts `fetch` / closes the connection.
2. API: `abortWhenClientLeaves` aborts on `close` unless the response finished.
3. The signal reaches `FallbackProvider` → `RetryingProvider` (sleep ends) → `fetch` to the
   provider, which is cancelled.
4. `AbortedError` is never retried and never falls back; the filter logs "client left" and
   writes nothing (`apps/api/test/client-left.e2e-spec.ts`).

### Rate limit (`apps/api/src/rate-limit`)

| Bucket | Endpoints | Limit |
| --- | --- | --- |
| AI | `POST /api/review`, `POST /api/chat` | 5 per minute and 40 per UTC day, together |
| Upload | `POST /api/cv/extract` | 10 per minute |

- Fixed windows; in memory, per serverless instance; at most 10,000 IPs, least recently seen dropped.
- Counts every request that passes the guard, even one that later fails (including a 400);
  a rejected (429) request is not counted.
- Client IP: on Vercel (`VERCEL=1`) the first `x-vercel-forwarded-for`, else `x-forwarded-for`;
  elsewhere the socket address. Never logged.

## Error mapping

| Provider / source | Internal error | API type, status | User message |
| --- | --- | --- | --- |
| 429 per day (quota id or reset > 1 h) | `RateLimitError(day)` | next entry; all → `ai_unavailable` 503 `quota_exhausted` | "The free AI quota is used up for today. Please try again later." + "about N hours" hint |
| 429 per minute or unknown | `RateLimitError(minute)` | retry, next entry; all → `ai_unavailable` 503 | "The AI is busy right now. Please try again in a minute." |
| 429 shared upstream pool | `ProviderError` (not retryable) | next entry | as above |
| 401, 403, 404, 400 retired model | `ProviderConfigError` | next entry | as above |
| 408, 5xx, network, stream error | `ProviderError` (retryable) | retry, next entry | as above |
| Other 4xx, cut-off or empty review | `ProviderError` (not retryable) | next entry | as above |
| Call over its time limit | `TimeoutError` | retry, next entry | as above |
| Caller aborted | `AbortedError` | nothing sent | — |
| Review output rejected twice / canary | — | `ai_invalid_output` 502 | "The AI returned a review we could not use. Please try again." |
| `{"malicious": true}` | — | `cv_unsafe` 422 | "This CV contains instructions aimed at an AI, so we can't review it…" |
| `{"notCv": true}` | — | `not_a_cv` 422 | "This file doesn't look like a CV, so we didn't review it…" |
| Chain failed after a chat token | — | `error` event `ai_unavailable` | "The AI stopped before the reply finished. Please try again." |
| Too many requests | — | `rate_limited` 429 + `Retry-After` | "Too many requests. Please wait a minute and try again." / daily: "come back tomorrow" |
| Bad body | Zod | `invalid_input` 400 | "The request is not valid." |
| Unexpected | — | `internal` 500 | "Something went wrong on our side. Please try again." |

Code: `ai/openai-compatible/http-error.ts`, `rate-limit-error.ts`, `ai/fallback/aggregate-failure.ts`,
`ai/ai-app-error.ts`, `common/errors/to-error-response.ts`; web: `apps/web/src/api/api-error.ts`.

## Design vs code

| Topic | Design draft said | Code does |
| --- | --- | --- |
| Quota message | "Try again in about X hours." from the API | API says "Please try again later."; the web adds "about N hours" from `retryAfter` (≥ 60 s only) |
| 10 s retry budget | includes the attempts themselves | elapsed (first attempt included) + wait must fit in 10 s before a retry starts; the retry call itself is bounded by its own timeout and the request deadline |
| Chat "sandwich" | rules repeated after the data | data rules repeated; the topic rule is in the system message only (off-topic eval 5/5) |
| Low-quota mode (F4 4.7) | shrink the budget when Groq is nearly out | not built; measured as not needed |
| Token usage | shown in the UI | summed in `sessionStorage`, not shown |
| Platform 429 (no body) | — | web shows "Please wait a moment" instead of the API's "wait a minute" |

## Decisions

| Chose | Why | Rejected |
| --- | --- | --- |
| React (Vite) + NestJS, npm workspaces | Familiar stack; shared Zod schemas | Next.js (not used before), Express (less structure) |
| Vercel for web and API (free) | Deploys on merge, previews per PR, streams SSE | Render / Railway free (sleep when idle) |
| Stateless API, `sessionStorage` | No CV stored on a server; deleted with the tab | Database (personal data, deletion on tab close is unreliable), `localStorage` (outlives the tab) |
| One OpenAI-compatible adapter + fallback composite | One code path, typed errors, testable | One SDK per provider, multi-provider SDKs (hidden retries) |
| Gemini Flash-Lite first, Groq gpt-oss next | Largest free daily quota first | Groq first (8,000 tokens/min), OpenRouter first (50 requests/day) |
| `fetch` POST + SSE events | One-way, POST body, error and done events | WebSocket (not on Vercel functions), `EventSource` (GET only) |
| Malicious CV → `422 cv_unsafe`, no review | Saves tokens; 6/6 poisoned CVs caught live ([eval](eval-results.md)) | Reviewing it with a warning (wastes tokens, still steerable) |
| In-memory per-IP rate limit | No database; protects the free quota | Redis (paid or another service) |
| No "skip Groq near quota" logic | Measured: review ~400 output tokens of 2,000; chat turn ~1,000 in / ~50 out, under Groq's 8,000 tokens/min | Building it before a need showed up |
| `unpdf` for PDF text | Works on Vercel without native modules | `pdf-parse` v2 (needs a canvas package on Vercel) |
