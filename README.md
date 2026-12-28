# CV Feedback Chatbot

[![CI](https://github.com/hieuvu121/CVReviewChatBot/actions/workflows/ci.yml/badge.svg)](https://github.com/hieuvu121/CVReviewChatBot/actions/workflows/ci.yml)

## Run locally

| Need              | Version               |
| ----------------- | --------------------- |
| Node.js           | 24 or newer, with npm |
| Docker (optional) | Compose v2            |

```bash
npm install
cp .env.example .env            # fill in AI_CHAIN and the keys, or set AI_CHAIN=fake
npm run build:shared            # api and web import the built shared package
npm run dev -w @cv-review/api   # http://localhost:3000/api/health
npm run dev -w @cv-review/web   # http://localhost:5173, forwards /api to the API
docker compose up --build       # or both in Docker: web :5173, API :3000
```

**Fake AI** (`AI_CHAIN=fake`): scripted replies, no keys, no quota; refused when
`NODE_ENV` or `VERCEL_ENV` is `production`. Tags in a chat question choose the scenario:
`#slow` (default), `#fail-before`, `#fail-mid`, `#truncated`, `#canary`, `#markdown`.
The per-IP limit still applies (5 AI requests a minute); restart the API to reset it.

## Environment variables

| Name                                                      | Required                        | Purpose                                                                                        |
| --------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------- |
| `AI_CHAIN`                                                | yes                             | Ordered `provider:model` list tried in turn, or `fake`                                         |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`    | for each provider in `AI_CHAIN` | Provider keys; server only                                                                     |
| `GEMINI_BASE_URL`, `GROQ_BASE_URL`, `OPENROUTER_BASE_URL` | no                              | Override a provider's base URL                                                                 |
| `PORT`                                                    | no                              | API port (default 3000)                                                                        |
| `API_PROXY_TARGET`                                        | no                              | Where the web dev server sends `/api` (default `http://localhost:3000`; set by Docker Compose) |
| `VERCEL`, `VERCEL_ENV`, `NODE_ENV`                        | set by the platform             | Client-IP source for the rate limit; blocks the fake AI in production                          |

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>sessionStorage] -->|/api/*| W[Web: React + Vite<br/>Vercel static + rewrite]
  W -->|rewrite| A[API: NestJS<br/>Vercel function]
  A --> F[FallbackProvider]
  F --> R1[Retrying: Gemini]
  F --> R2[Retrying: Groq 20b]
  F --> R3[Retrying: Groq 120b]
  F --> R4[Retrying: OpenRouter]
```

- Stateless API: the browser sends the CV text, review and history with each request.
- The review is one JSON call, validated with Zod; the chat streams over SSE.
- All providers share one OpenAI-compatible adapter; order and models come from `AI_CHAIN`.
- Details and sequence diagrams: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); API contract:
  [docs/design/API.md](docs/design/API.md); UI tokens: [docs/UI.md](docs/UI.md).

## Repo structure

| Path              | Contents                                                                 |
| ----------------- | ------------------------------------------------------------------------ |
| `apps/web`        | React 19 + Vite UI: upload, review cards, streamed chat                  |
| `apps/api`        | NestJS 12 API: PDF extraction, prompts, AI chain, validation, rate limit |
| `packages/shared` | Zod schemas, error types and limits used by both apps                    |

## Requirements map

| Requirement                                                 | Status   | Code                                                                          | Proof                                                                               |
| ----------------------------------------------------------- | -------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| F1 Upload + server extraction, clear errors                 | Done     | `apps/api/src/cv`, `apps/web/src/features/upload`                             | `test/cv-extract.e2e-spec.ts`, `UploadScreen.test.tsx`                              |
| F2 Review: 3 strengths, 3 fixes, rewrites, schema-validated | Done     | `apps/api/src/review`, `src/prompt/review-prompt.ts`                          | `review-validator.spec.ts`, `test/review.e2e-spec.ts`                               |
| F3 Streamed chat: Stop, auto-scroll, chips, safe Markdown   | Done     | `apps/api/src/chat`, `apps/web/src/features/chat`                             | `test/chat.e2e-spec.ts`, `useChat.test.ts`, `ReplyMarkdown.test.tsx`                |
| F4 Timeouts, retry, fallback, errors with Retry             | Done     | `apps/api/src/ai`                                                             | `retrying-provider.spec.ts`, `fallback-provider.spec.ts`, `stream-deadline.spec.ts` |
| F5 Prompt-injection resistance                              | Done     | `src/prompt`, `src/review/review-validator.ts`, `src/chat/canary-holdback.ts` | `review.e2e-spec.ts` → "prompt injection (F5)"; [live eval](docs/eval-results.md)   |
| F6 Data lifecycle, no CV in logs                            | Done     | `apps/web/src/session`, `apps/api/src/rate-limit`                             | `App.test.tsx`, `test/no-user-data-in-logs.e2e-spec.ts`                             |
| Full flow upload → review → chat                            | Done     | —                                                                             | `test/chat.e2e-spec.ts` → "extracts a PDF, reviews it and answers"                  |
| CI blocks merging on failure                                | Done     | `.github/workflows/ci.yml` + branch protection on `main`                      | GitHub settings                                                                     |
| E2E (bonus)                                                 | Not done | —                                                                             | Playwright run by hand at 360 / 1280 px                                             |
| Stretch: token usage shown                                  | Not done | usage summed in `sessionStorage` only                                         | —                                                                                   |

## Key decisions

- Chose Vercel for web and API because it is free, deploys on merge and streams SSE.
- Chose a stateless API with `sessionStorage` because no CV is ever stored on the server.
- Chose one OpenAI-compatible adapter because all three providers speak that format.
- Chose a configurable chain (Gemini → Groq → OpenRouter) because Gemini has the largest free quota.
- Chose SSE over `fetch` because it is one-way, works with POST and needs no library.
- Chose to reject a malicious CV (`cv_unsafe`) because reviewing it wastes tokens and helps no one.
- Chose an in-memory rate limit because it needs no database; it is approximate per instance.

Trade-offs and rejected options: [docs/ARCHITECTURE.md → Decisions](docs/ARCHITECTURE.md#decisions).

## Reliability

| Mechanism      | Setting                                                                       |
| -------------- | ----------------------------------------------------------------------------- |
| Timeouts       | Review 25 s per attempt; chat first chunk 12 s, gap 10 s, whole reply 60 s    |
| Retry          | 1 retry per provider, 1 s backoff + jitter, at most 10 s per provider         |
| Fallback       | Next `AI_CHAIN` entry; chat only before the first token                       |
| Request budget | Review 50 s in all; chat first token 25 s                                     |
| Rate limit     | Per IP: review + chat 5/min and 40/day, upload 10/min → `429` + `Retry-After` |

Details: [docs/ARCHITECTURE.md → Reliability](docs/ARCHITECTURE.md#reliability).

## Prompt-injection defence

| Layer             | What it does                                                                    |
| ----------------- | ------------------------------------------------------------------------------- |
| Delimiters        | CV in `<cv_document id=random>`; look-alike tags removed                        |
| Sandwich rules    | Rules in the system prompt, data rules repeated after the data                  |
| Malicious verdict | Model replies `{"malicious": true}` → `422 cv_unsafe`, no retry                 |
| Output checks     | Schema, English, bullets from the CV, no invented tools or numbers              |
| Canary            | Random code in the prompt; output with it is blocked (chat holds back 16 chars) |
| Least privilege   | No tools, no data, no secrets in the prompt                                     |
| Safe rendering    | No HTML, no images loaded, http(s)/mailto links only                            |

Live eval: 6/6 poisoned CVs → `cv_unsafe`; off-topic chat 5/5 refused on Gemini and on Groq
([docs/eval-results.md](docs/eval-results.md)). Details: [docs/SECURITY.md](docs/SECURITY.md).

## Data and privacy

| Data                  | Where                                                  | Kept until               |
| --------------------- | ------------------------------------------------------ | ------------------------ |
| CV text, review, chat | Browser `sessionStorage` (this tab only)               | Tab closed or Start over |
| Uploaded PDF          | API memory during the request                          | The response is sent     |
| Logs                  | Method, path, status, duration, request id, error type | Platform retention       |

Logs never contain CV text, file names, questions or replies
(`test/no-user-data-in-logs.e2e-spec.ts`). The client IP is used in memory for the rate limit
only and never logged (`apps/api/src/rate-limit/client-ip.ts`).

## Tests and CI/CD

```bash
npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
npm run eval:injection -w @cv-review/api   # manual, real AI, needs a running API
```

| Type                                       | Count                      | Tool                        |
| ------------------------------------------ | -------------------------- | --------------------------- |
| Unit + integration (API, fake AI provider) | 409                        | Vitest + Supertest          |
| Unit + component (web)                     | 121                        | Vitest + Testing Library    |
| Schemas (shared)                           | 45                         | Vitest                      |
| Live eval (manual)                         | 6 injection + 7 chat cases | `scripts/injection-eval.ts` |

- CI (GitHub Actions, every push and PR): install, lint, format, typecheck, tests, build.
- CD: Vercel Git integration; every PR gets previews, `main` deploys to production.
- No test calls a real AI or needs a key.

## Known limitations

- Chat may go off-topic under persistent attempts; the real risk is quota use, limited by
  rate limits and input caps; the model has no tools or other users' data.
- Rate limit is per serverless instance, so approximate.
- The fact check misses tools written in lower case ("jest").
- The language check is a heuristic; a CV with many accented names may be flagged.
- Scanned PDFs are refused (no OCR).
- No E2E tests in the repo yet (Playwright was run by hand).
- Streaming and the client IP behind the Vercel rewrite are not yet checked on production.

## With more time

- Per-user accounts and quotas, bot protection, a topic classifier.
- Playwright E2E in CI, using the fake AI.
- Skip a provider early when its quota is nearly used up.

More: [docs/documentation/NEXT_STEPS.md](docs/documentation/NEXT_STEPS.md).

## AI usage

Built with Claude Code under a step-by-step plan; every step was reviewed, and rejected or
corrected AI output is logged in [docs/documentation/AI_USAGE.md](docs/documentation/AI_USAGE.md).
