# Architecture

## Components

```mermaid
flowchart LR
  subgraph Browser
    UI[React app] --- SS[(sessionStorage<br/>CV, review, chat)]
  end
  subgraph Vercel
    WEB[Web project<br/>static files + /api rewrite]
    subgraph API[API project: NestJS function]
      RL[Rate-limit guard] --> CV[CvController<br/>unpdf]
      RL --> RV[ReviewService]
      RL --> CH[ChatService]
      RV --> AI[AI chain]
      CH --> AI
    end
  end
  UI -->|HTTPS| WEB -->|rewrite /api/*| RL
  AI --> G[Gemini] & Q[Groq] & O[OpenRouter]
```

| Part | Code | Notes |
| --- | --- | --- |
| Web | `apps/web` | Upload, review cards, streamed chat; state in `sessionStorage` |
| API | `apps/api` | Stateless: every request carries the CV text it needs |
| Shared | `packages/shared` | Zod request/response schemas, error types, limits |
| Hosting | `apps/web/vercel.json` | Two Vercel projects; the web project rewrites `/api/*` to the API |

## Review flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant M as AI chain
  B->>A: POST /api/cv/extract (PDF, ≤ 4 MB)
  A-->>B: cvText, pageCount, truncated, likelyNonEnglish
  B->>A: POST /api/review { cvText }
  A->>A: injection detector (log only), build prompt with delimiters + canary
  A->>M: generate (JSON mode, max 2,000 tokens)
  M-->>A: text
  A->>A: validate: canary, JSON, malicious verdict, schema, English, bullets, facts
  alt valid
    A-->>B: 200 { review, meta }
  else {"malicious": true}
    A-->>B: 422 cv_unsafe (no retry)
  else invalid, time left
    A->>M: one retry, rejected entry tried last
  end
```

- Budget: 50 s for the whole review; a retry starts only if 15 s remain.
- Code: `apps/api/src/review/review.service.ts`, `review-validator.ts`, `src/prompt/review-prompt.ts`.

## Chat (SSE)

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant M as AI chain
  B->>A: POST /api/chat { cvText, review, history ≤ 10, question ≤ 500 }
  A->>A: trim history to a 6,000-token input budget
  A->>M: stream (max 1,000 tokens)
  Note over A,M: before the first token, a failure can fall back to the next entry
  M-->>A: first chunk
  A-->>B: 200 text/event-stream (headers sent only now)
  loop tokens
    M-->>A: chunk
    A-->>B: event: token (last 16 chars held back for the canary check)
  end
  A-->>B: event: done { provider, model, usage, truncated? }
  Note over B,A: failure after a token → event: error; Stop aborts the AI call
```

- Errors before the first token are a normal JSON error with `Retry-After`.
- The stream is never compressed (`apps/api/test/chat.e2e-spec.ts`).
- Code: `apps/api/src/chat`, `src/common/http/sse.ts`, `apps/web/src/features/chat`.

## AI layer

```mermaid
flowchart LR
  S[Review / Chat service] --> F[FallbackProvider]
  F --> R1[RetryingProvider] --> P1[OpenAICompatibleProvider<br/>gemini]
  F --> R2[RetryingProvider] --> P2[OpenAICompatibleProvider<br/>groq]
  F --> R3[...] --> P3[openrouter]
```

| Layer | Job | Settings |
| --- | --- | --- |
| `OpenAICompatibleProvider` | One adapter for all providers; maps HTTP errors to typed errors | Generate 25 s; stream first chunk 12 s, gap 10 s, total 60 s |
| `RetryingProvider` | Retries timeouts, 5xx, network errors, per-minute 429 | 1 retry, 1 s backoff + 0–1 s jitter, 10 s per entry, waits `Retry-After` ≤ 5 s |
| `FallbackProvider` | Walks `AI_CHAIN` in order; a per-day 429 or config error skips at once | Whole request: review 50 s, chat first token 25 s |
| `AI_CHAIN=fake` | Scripted provider for local development | Refused when `NODE_ENV` / `VERCEL_ENV` is `production` |

- Chain in use: `gemini:gemini-3.5-flash-lite, groq:openai/gpt-oss-20b, groq:openai/gpt-oss-120b, openrouter:google/gemma-4-31b-it:free`.
- Services know nothing about retries or fallback; tests swap in a fake provider
  (`apps/api/src/ai/testing/fake-provider.ts`).
- Proof: `retrying-provider.spec.ts`, `fallback-provider.spec.ts`, `stream-deadline.spec.ts`,
  `request-deadline.spec.ts` in `apps/api/src/ai`.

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
