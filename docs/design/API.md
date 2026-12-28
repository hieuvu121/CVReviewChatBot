# API contract

The contract between the React app (`apps/web`) and the NestJS API (`apps/api`).
Every request and response shape here has a Zod schema in `packages/shared`.
Changing this file means changing those schemas, the backend, the frontend and the tests together.

The server is stateless: it never stores the CV or the conversation. The client keeps
them in `sessionStorage` and sends what each request needs.

## Endpoints

| Method | Path | Purpose | Response |
| --- | --- | --- | --- |
| GET | `/api/health` | Liveness check | JSON |
| POST | `/api/cv/extract` | Upload a PDF, extract its text | JSON |
| POST | `/api/review` | Structured first review | JSON |
| POST | `/api/chat` | Follow-up answer | Stream (SSE format) |

There is no delete endpoint: the server never holds the CV.

---

### `GET /api/health`

```json
{ "status": "ok" }
```

- Used by the post-deploy smoke check. Never calls an AI provider.

### `POST /api/cv/extract`

Request: `multipart/form-data`, field `file` (PDF, max 4 MB = `LIMITS.cvFileMaxBytes`). Limits: see "Size limits" below; checks and messages: `apps/api/src/cv`.

Response `200`:

```json
{
  "fileName": "nguyen-van-a.pdf",
  "sizeBytes": 245760,
  "pageCount": 2,
  "cvText": "…",
  "charCount": 6830,
  "truncated": false,
  "likelyNonEnglish": false
}
```

- Separate from `/api/review` so file errors and AI errors stay distinct, the UI can show
  progress step by step (uploading → reading → analysing), and retrying a failed review
  does not require uploading the file again.
- `cvText` goes back to the client (stateless server).
- `truncated: true` when the text was cut to the maximum length; the UI tells the user.
- `likelyNonEnglish: true` when the CV looks non-English: many letters outside A–Z, or more
  French/Spanish/German/Portuguese/Italian function words than English ones
  (`apps/api/src/review/english-check.ts`). The UI warns but continues (English-only app).

### `POST /api/review`

Request:

```json
{ "cvText": "…" }
```

Response `200`:

```json
{
  "review": {
    "verdict": "Clear, relevant experience, but achievements lack measurable results.",
    "strengths": [
      { "title": "Relevant stack", "detail": "Three years with React and NestJS match a full-stack role." },
      { "title": "Compact layout", "detail": "One page with clear sections; easy to skim." },
      { "title": "Side projects", "detail": "Linked GitHub projects show initiative." }
    ],
    "fixes": [
      { "title": "Quantify achievements", "detail": "Give each bullet a measurable result: %, time, users." },
      { "title": "Shorten the summary", "detail": "Cut six sentences to two or three about role and strengths." },
      { "title": "Drop unrelated skills", "detail": "Office tools dilute the technical skills section." }
    ],
    "rewrittenBullets": [
      {
        "original": "Built APIs for the sales system",
        "improved": "Built 12 NestJS REST APIs that cut order processing time by 30%",
        "reason": "Names the technology and adds a measurable result."
      }
    ],
    "suggestedQuestions": [
      "Can you rewrite my summary?",
      "What numbers can I add if I don't remember exact figures?",
      "Which skills should I list first?"
    ]
  },
  "meta": {
    "provider": "gemini",
    "model": "…",
    "usage": { "inputTokens": 1830, "outputTokens": 612, "totalTokens": 2442 },
    "rateLimit": null
  }
}
```

- Not streamed: the review is validated in full against the review schema before display.
- `review` follows the shared review schema (`packages/shared/src/schemas/review.ts`):
  `verdict` (1–3 sentences), exactly 3 `strengths` and 3 `fixes` as `{ title, detail }`,
  2–3 `rewrittenBullets` as `{ original, improved, reason }`, optional
  `suggestedQuestions` (≤ 3). All plain text, always in English.
- `meta` is kept separate from `review`: it feeds the token-usage display and debugging.
- Reserved for the stretch goal: optional `jobDescription` in the request.

### `POST /api/chat`

Request:

```json
{
  "cvText": "…",
  "review": { "…": "…" },
  "history": [
    { "role": "user", "content": "…" },
    { "role": "assistant", "content": "…" }
  ],
  "question": "How can I improve my summary?"
}
```

- `review` is sent so answers stay consistent with the review shown; validated against
  the review schema and treated as untrusted data.
- `history` accepts only `user` and `assistant` roles. The client can never send a
  `system` message; the server alone builds the system prompt.
- `question` is separate from `history`, so the server can trim history to the last
  N turns without losing the new question.

Response: `200`, `Content-Type: text/event-stream`, SSE-formatted events:

```
event: token
data: {"text":"You should"}

event: token
data: {"text":" add numbers"}

event: done
data: {"provider":"gemini","model":"…","usage":{"inputTokens":2100,"outputTokens":412,"totalTokens":2512},"rateLimit":null}
```

or, on failure after streaming started:

```
event: error
data: {"type":"ai_unavailable","message":"…","retryable":true,"reason":"temporarily_unavailable"}
```

- A stream always ends with exactly one `done` or one `error` event.
- `done` may carry `"truncated": true` (added 2026-12-25): the reply was cut off by the
  token limit or a content filter. The text already streamed is kept and the UI marks it as
  cut off. The field is absent when the reply is complete. (The review, not streamed, treats
  a cut-off reply as an error instead.)
- Errors before streaming starts use a normal JSON error response (see below).
- Headers: `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`.
- Never compressed (no `Content-Encoding`), whatever `Accept-Encoding` asks: compression
  buffers the stream. Any future compression middleware must skip `text/event-stream`
  (added 2026-12-27).
- The server aborts the upstream AI call when the client disconnects (Stop button).

---

## Usage and rate-limit metadata

Returned in `meta` (review) and in the `done` event (chat).

```ts
usage: {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
} | null;                      // null if the provider did not report it

rateLimit: {
  remainingRequests?: number;  // in the provider's request window (Groq: per day)
  remainingTokens?: number;    // in the provider's token window (Groq: per minute)
  resetRequestsAt?: string;    // ISO time
  resetTokensAt?: string;      // ISO time
} | null;                      // null when the provider gives no such data (e.g. Gemini)
```

- Collected from each provider response; no separate usage endpoint.
- The client adds `usage` up per session in `sessionStorage`; it is not shown in the UI yet.
- Streaming requests must ask the provider for usage (`stream_options.include_usage`).

---

## Error format

Every error — a JSON error response or an `error` event in a stream — has the same shape:

```json
{
  "error": {
    "type": "ai_unavailable",
    "message": "Plain-language message for the user",
    "retryable": true,
    "retryAfter": 3600,
    "reason": "quota_exhausted"
  }
}
```

(In a stream, the `data` of the `error` event is the inner object.)

| `type` | HTTP | `retryable` | When |
| --- | --- | --- | --- |
| `invalid_input` | 400 | false | Request does not match the schema |
| `unsupported_file` | 415 | false | Not a PDF |
| `file_too_large` | 413 | false | Over ~4 MB |
| `pdf_unreadable` | 422 | false | Corrupt or encrypted PDF |
| `pdf_no_text` | 422 | false | Scanned PDF with no text layer |
| `cv_too_short` | 422 | false | Too little text to be a CV |
| `cv_unsafe` | 422 | false | The AI found instructions aimed at it in the CV and did not review it (added 2026-12-27) |
| `not_a_cv` | 422 | false | The AI judged the document not a CV and did not review it (added 2026-12-28) |
| `rate_limited` | 429 | true | This app's own per-IP limit: review + chat together 5/minute and 40/day, upload 10/minute; with `retryAfter` and `Retry-After` (`apps/api/src/rate-limit`) |
| `ai_unavailable` | 503 | true | Every provider failed; `reason`: `quota_exhausted` / `temporarily_unavailable` |
| `ai_invalid_output` | 502 | true | AI output failed the schema or a safety check (e.g. system-prompt leak) after retry |
| `internal` | 500 | true | Unexpected error |

- `retryAfter` (seconds) and `reason` are optional.
- The frontend has one error component; `retryable` decides whether it shows Retry.
- Tests and UI rely on `type`, never on `message` wording.
- Never expose stack traces, keys or raw provider messages.

---

## Rules for every endpoint

- Request and response schemas live in `packages/shared`; the backend validates with a
  Zod validation pipe, the frontend imports the same types.
- Size limits (`LIMITS` in `packages/shared`): file 4 MB, `cvText` 12,000 characters;
  chat: `question` ≤ 500 characters, each `history` message ≤ 2,000
  characters, `history` ≤ 10 messages. The server may send the AI fewer history messages
  (6,000-token input budget, oldest dropped first).
- JSON body limit: the largest valid chat request in the worst case (every character
  escaped to 6 bytes) plus 16 KB, derived from `LIMITS` (`apps/api/src/common/http/body-limit.ts`);
  Express's 100 kB default would refuse a valid chat request. Larger → `invalid_input` 400.
- Every response carries an `X-Request-Id` header: a safe incoming id is reused, anything
  else is replaced by a new UUID (`request-id.middleware.ts`). Logs contain metadata plus
  this id, never CV or chat content.
- No `/v1` prefix: frontend and backend ship together from one repo.
- All user-facing text (messages, review, chat) is in English.
