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

Stateless API; the browser keeps the session. Flows and sequence diagrams:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md); API contract: [docs/design/API.md](docs/design/API.md).

## Repo structure

| Path                                        | Contents                                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `apps/web/src/features/`                    | `upload`, `review`, `chat` screens and their logic                                           |
| `apps/web/src/session/`                     | `sessionStorage` store for the CV, review and chat                                           |
| `apps/api/src/cv/`                          | PDF checks and text extraction                                                               |
| `apps/api/src/review/`, `src/chat/`         | Review and streamed chat services, output validation                                         |
| `apps/api/src/prompt/`                      | Prompt builders, delimiters, canary                                                          |
| `apps/api/src/ai/`                          | Provider adapter, retry, fallback, deadlines, fake AI                                        |
| `apps/api/src/rate-limit/`, `src/security/` | Per-IP limits, injection pattern detector                                                    |
| `apps/api/test/`                            | Integration tests (fake AI provider)                                                         |
| `apps/api/scripts/`                         | Manual live eval (`injection-eval.ts`)                                                       |
| `packages/shared/`                          | Zod schemas, `LIMITS`, error types used by both apps                                         |
| `docs/`                                     | [Index](docs/README.md): architecture, API, security, UI, eval results, AI usage, next steps |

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
- Chose to reject a document that is not a CV (`not_a_cv`) for the same reason, with its own message.
- Chose an in-memory rate limit because it needs no database; it is approximate per instance.

Trade-offs and rejected options: [docs/ARCHITECTURE.md → Decisions](docs/ARCHITECTURE.md#decisions).

## Reliability

Every AI call has a timeout, one retry with backoff, then falls back along `AI_CHAIN`;
per-IP rate limits protect the free quota. Numbers, flows and the error mapping:
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md#reliability).

## Prompt-injection defence

Layered: delimited data, repeated rules, a `cv_unsafe` verdict for malicious CVs, output
validation, a canary, no tools, safe rendering. Live eval: 6/6 poisoned CVs → `cv_unsafe`,
4/4 documents that are not CVs → `not_a_cv` while real CVs are still reviewed, off-topic chat
5/5 refused on Gemini and Groq. Details: [docs/SECURITY.md](docs/SECURITY.md),
results: [docs/eval-results.md](docs/eval-results.md).

## Data and privacy

The CV, review and chat live only in the browser tab (`sessionStorage`) and are deleted on
Start over or when the tab closes; the server stores nothing and never logs CV or chat text.
Details: [docs/SECURITY.md](docs/SECURITY.md#logging-and-privacy).

## Tests and CI/CD

```bash
npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
npm run eval:injection -w @cv-review/api   # manual, real AI, needs a running API
```

| Type                                       | Count                                        | Tool                        |
| ------------------------------------------ | -------------------------------------------- | --------------------------- |
| Unit + integration (API, fake AI provider) | 414                                          | Vitest + Supertest          |
| Unit + component (web)                     | 139                                          | Vitest + Testing Library    |
| Schemas (shared)                           | 45                                           | Vitest                      |
| Live eval (manual)                         | 6 injection + 4 non-CV + 2 CV + 7 chat cases | `scripts/injection-eval.ts` |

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

- User accounts and a database, with a profile for each user that later reviews and the chat
  build on.
- A pipeline that pulls the user's GitHub repositories, builds a tree of the code, links each
  CV claim to it, and asks questions grounded in that code, both to help the user revise and
  to check they understand what their CV says.

More: [docs/documentation/NEXT_STEPS.md](docs/documentation/NEXT_STEPS.md).

## AI usage

Built with Claude Code under a step-by-step plan; every step was reviewed, and rejected or
corrected AI output is logged in [docs/documentation/AI_USAGE.md](docs/documentation/AI_USAGE.md).
