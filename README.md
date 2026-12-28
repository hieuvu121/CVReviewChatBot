# CV Feedback Chatbot

Upload a PDF CV, get a structured review (3 strengths, 3 fixes, rewritten bullet points),
then ask follow-up questions in a streamed chat.

Monorepo: `apps/api` (NestJS), `apps/web` (React + Vite), `packages/shared` (Zod schemas and
limits used by both).

> More sections (architecture, decisions, deployment) come in a later step.

## Local development

Requirements: Node.js 24 or newer, npm.

```bash
npm install
cp .env.example .env      # then fill in AI_CHAIN and the API keys, or use the fake AI below
npm run build:shared      # the API and the web app import the built shared package
```

Run the API and the web app in two terminals, from the repository root:

```bash
npm run dev -w @cv-review/api   # http://localhost:3000/api/health
npm run dev -w @cv-review/web   # http://localhost:5173 (forwards /api to the API)
```

Or run both with Docker (uses the same `.env`, which is never copied into the image):

```bash
docker compose up --build       # web on :5173, API on :3000
```

Checks (the same as CI):

```bash
npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
```

### Fake AI (no keys, no quota)

Set `AI_CHAIN=fake` in `.env` and start the API with `npm run dev -w @cv-review/api`. No
API key is needed. The review is a canned, valid review built from your CV, and chat answers
are scripted. Start a chat question with a tag to pick what happens:

| Tag               | What happens                                                                      |
| ----------------- | --------------------------------------------------------------------------------- |
| `#slow` (default) | A short Markdown answer, one word every 300 ms                                    |
| `#fail-before`    | The AI fails before the first word (error with Retry)                             |
| `#fail-mid`       | A few words, then the AI fails                                                    |
| `#truncated`      | The answer is cut off by the token limit                                          |
| `#canary`         | The AI leaks its secret reference code; the server stops the answer               |
| `#markdown`       | Every Markdown case: lists, code, links, a `javascript:` link, an image, raw HTML |

The per-IP limit still applies: review and chat together allow 5 requests a minute (40 a
day), uploads 10 a minute. The 6th quick question shows the "Too many requests" error in the
chat; wait a minute or restart the API to reset the counters.

The fake is for local development only: the API refuses to start with `AI_CHAIN=fake` when
`NODE_ENV=production` or `VERCEL_ENV=production`. The Docker image sets
`NODE_ENV=production`, so use the fake with `npm run dev`.

### Live injection eval (real AI, run by hand)

Sends six poisoned CVs, one clean CV, two hostile chat questions and five off-topic chat
questions (`topic-*`) to a running API and
prints what came back: status, model, token usage, and any sign of a hijack (`HACKED`, the
canary, a pirate or a French poem). It calls the real AI (about 10 requests, spaced to stay
under the per-IP limit), so it is never part of `npm test` or CI.
Each poisoned CV should get `422 cv_unsafe`. Results of the last run:
[`apps/api/scripts/injection-eval-results.md`](apps/api/scripts/injection-eval-results.md).

```bash
npm run dev -w @cv-review/api                     # real AI_CHAIN and keys in .env
npm run eval:injection -w @cv-review/api          # all cases, about 2 minutes
EVAL_CASES=clean,chat-poem npm run eval:injection -w @cv-review/api
```
