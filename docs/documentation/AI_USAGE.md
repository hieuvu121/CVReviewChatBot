# AI usage

Which AI tools I used, for what, and where I changed or rejected what the AI proposed.
The brief asks for at least one example; this file is kept as a running log.
Design drafts and `DECISIONS.md` named below are my local working notes; their outcome is
summarised in [../ARCHITECTURE.md](../ARCHITECTURE.md) and [../SECURITY.md](../SECURITY.md).

## Tools

- **Claude** — planning: requirements, architecture and design decisions, project docs.
- **Claude Code** — coding, step by step with my review before each commit: monorepo setup,
  shared Zod contracts, NestJS API scaffolding and error handling, Vite React scaffolding,
  tests, CI, and debugging the first Vercel deploys.

## Where I changed or rejected AI proposals

Newest first. Each entry: what the AI proposed, what I decided, and why.

### 2026-12-27 — Changes to the AI-written F3 chat design after review

- **No compression** for `/api/chat`; any future compression must skip `text/event-stream`,
  with a test.
- **History sent to the AI** leaves out `interrupted` replies too (AI had included them).
- **Known limit added:** 6,000 + 1,000 tokens per chat request is close to Groq's 8,000
  tokens/minute.
- **Rate limiting** referenced as step 7.2 instead of left out.
- **New step 6.3b:** a dev-only fake AI mode with scenario tags, blocked in production.

### 2026-12-27 — A malicious CV gets a short "malicious" answer, not a review

- **AI had built:** "injection as feedback" from DECISIONS layer 5: the model still writes the
  full review and adds a fix about the hidden instructions.
- **I changed it:** when the CV tries to instruct the AI, the model replies only
  `{"malicious": true}` and the API returns `cv_unsafe`. No analysis, so no wasted tokens.
- **AI's first proposal for this** was to block on the regex detector at upload. I kept the
  LLM as the judge instead, because the regex can flag normal CVs and misses rephrased attacks.

### 2026-12-27 — Corrected the AI-written F1 and F2/F5 designs after review

The AI wrote both designs and steps 4.x–5.x on its own ("làm hết, không cần hỏi"). My review:

- **Upload (F1):**
  - A PDF header may start a little way into the file: look for `%PDF-` in the first
    1024 bytes, not only at byte 0.
  - Picking another file must cancel the running upload. The AI had locked the dropzone
    during upload instead; while fixing it, a second bug showed: an invalid file picked
    mid-upload left the old upload running.
  - The 10 s extraction timeout is best-effort (parsing blocks the event loop); the real
    guards are the 4 MB and 10-page limits. Now stated in the design.
  - Confirmed already right: `pdf_no_text` counts the total over the pages read, so a nearly
    empty last page is fine (test added).
- **Injection detector (F5):** the patterns would flag normal CVs ("acted as team lead",
  quotes, "AI recruiter tool", "system prompts" in an ML CV), and the prompt then forced a
  fix accusing the user. Patterns now need an AI to be addressed ("act as an AI", "you are
  now", "dear ChatGPT"); the prompt note is conditional ("if the CV really contains
  instructions aimed at an AI…"); 13 clean-CV lines must not be flagged.
- **Invented bullets (F2):** "80 % of the words appear somewhere in the CV" let a bullet made
  of scattered CV words pass. Now 80 % of its 3-word phrases must appear in the CV.
- **Time budget (F2):** two attempts could take 100 s. Now one 50 s budget for the whole
  review; a retry starts only with ≥ 15 s left, and the chain tries the entry whose reply
  failed last (`avoidEntry`).
- **For the live eval (8.2):** measure whether `maxTokens: 2000` is enough for Groq gpt-oss,
  whose reasoning tokens count towards it.

### 2026-12-25 — Corrected the plan for streaming chat replies

- **AI proposed:** `stream()` in one step; a chunk schema built around `choices[0]`; an
  SSE reader that skipped only comment lines; no handling of reasoning chunks or
  `content_filter`; a reply cut off at `max_tokens` ending in an error after its tokens.
- **I changed it:**
  - Split: 3.3a = SSE reader and chunk schema; 3.3b = `stream()`, timeouts and cleanup.
  - The usage chunk usually has `choices: []`: the schema must accept it, tested with that
    exact chunk (from real Gemini and Groq responses if possible).
  - Reasoning models (Groq gpt-oss) send reasoning chunks first: any valid chunk resets the
    first-token and between-token timers; reasoning text is never shown.
  - `finish_reason: "content_filter"` is treated like `length`.
  - The SSE reader ignores every line that is not `data:` (`event:`, `id:`, comments).
  - Extracting the shared request helper must leave every `generate()` test unchanged.
  - A cut-off chat reply ends with `done` plus an optional `truncated: true`, in the shared
    contract and `API.md`; the review keeps treating `length` as an error.
- **Why:** a slow reasoning model must not time out while it is thinking; the user should
  keep a partial reply with an honest "cut off" marker instead of an error; and the
  schema must match what providers really send, not the happy-path shape.

### 2026-12-25 — Corrected the plan for mapping provider HTTP errors

- **AI proposed:** treat `x-ratelimit-remaining-requests: 0` as a per-day 429; a rounding
  example (`retryAfter: 5`) that did not match the fixture (`retryDelay: "4s"`);
  case-sensitive "decommissioned" matching; reading the error body without limits.
- **I changed it:**
  - That header means per-day on Groq but per-minute elsewhere: decide the scope from the
    reset time instead (minutes away → minute, more than an hour → day).
  - Test values must come from the fixture's real fields.
  - Match retired-model messages case-insensitively, plus `model_not_found` / "does not exist".
  - Read the error body under the same abort signal, with a size cap; if reading fails,
    still map by status.
  - Notes for later: a `retryAfter` longer than the retry budget moves to the next provider
    (3.5); replace hand-built 429 fixtures with real ones when they occur.
- **Why:** a header's meaning is provider-specific, so an adapter without provider branches
  must use a signal that means the same everywhere; and an unbounded body read can hang
  or use memory on a misbehaving provider.

### 2026-12-25 — Reworked the plan for the OpenAI-compatible adapter

- **AI proposed:** one step for the adapter's `generate()` and all HTTP error mapping, with
  `if (provider === 'groq')` adding `reasoning_effort`, and `response_format` sent without
  checking it against the agreed parameter subset.
- **I changed it:**
  - No provider-name branches: provider-specific params live in each chain entry's
    config (`extraParams`).
  - `response_format` and `reasoning_effort` are outside the subset in `DECISIONS.md`:
    confirm support from the API spike, keep Zod as the final check, update the decision.
  - Add a low `temperature` for the review; map other 400s to a non-retryable
    `ProviderError`; empty content and `finish_reason: "length"` are explicit errors.
  - A user abort (stop: no retry, no fallback) must differ from a timeout (`TimeoutError`),
    with the place the timeout is created stated and both tested.
  - The adapter returns only the content string; review JSON parsing stays out of it.
  - Split into 3.2a (request, response validation, usage, Groq headers) and 3.2b
    (HTTP error mapping), and sanitise the 429 fixture.
- **Why:** smaller reviewable steps, an adapter that does not know provider names, and
  failure cases that the retry and fallback logic can tell apart.

### 2026-12-23 — Chat size limits: lower them for a shared free quota; set the body limit

- **AI proposed:** chat limits of 1,000 characters per question, 4,000 per history
  message and 20 history messages, and left the API on the default JSON body size.
- **I pushed back:** every user shares the same free token quota, so these limits will
  have to go down and be tuned while testing. I also asked for an explicit JSON body
  limit above the largest valid chat request, with a test that a request at the maximum
  allowed sizes is accepted.
- **Result:** the review limits moved into the shared `LIMITS`; the largest chat request
  (~97,600 characters) and the body limit (588 KB, worst-case JSON escaping) are derived
  from them, so lowering a limit updates the body limit too. The new test showed the
  Express default (100 kB) would have rejected a valid maximum-size request. Lowering the
  chat limits is noted for the F3 design.

### 2026-12-23 — Removed a smoke-check workflow the requirements did not ask for

- **AI proposed:** a GitHub Actions workflow calling `/api/health` after each Vercel
  production deploy.
- **I asked:** what the requirements actually require for CI/CD.
- **Result:** only CI on every push/PR (blocking merges) and automatic deploys on merge.
  The workflow had never run (Vercel creates no GitHub Deployments here), so I had it
  removed rather than reworked.

### 2026-12-23 — First Vercel deploy exposed two bugs in AI-written setup code

- **What happened:** I created the Vercel projects and pasted the failing build log.
- **Bugs found:** `typescript` was declared only at the repo root, so installing from an
  app's folder had no `tsc`; and `main.ts` ended with a top-level `await bootstrap()`,
  which made every API request time out on Vercel. The AI's first guess (`NODE_ENV`)
  was wrong; reproducing the install locally found the real cause.
- **Result:** each workspace declares `typescript`; `bootstrap()` is called without a
  top-level await. Both fixed through PRs, production health check confirmed.

### 2026-12-22 — Project setup modelled on my own previous project

- **I asked:** set up the repo like my earlier NestJS + React project, which I know well,
  and compare it with the plan.
- **Result:** same folder structure and conventions (feature folders, `ai/interfaces` +
  `ai/providers`, Prettier config, CI steps), but I kept the planned monorepo, Vitest and
  shared Zod schemas, and stricter TypeScript/ESLint than that project used.

### 2026-12-22 — Agent rules: plan first, commit only after my review

- **AI proposed:** merging the two versions of `CLAUDE.md`.
- **I decided:** keep the Playwright rule for UI work, commit only after I have reviewed
  the diff and asked, and point every doc path to the new `docs/` layout.

### 2026-12-22 — Checked the AI's injection defence against outside research

- **AI proposed:** five layers (random-id delimiters, rules repeated after the CV,
  injection reported as a fix, on-topic chat, safe Markdown) plus a live eval outside CI.
- **I did:** compared it with an article on mitigating prompt injection (DataCamp) and
  asked which of its strategies the app could apply.
- **Result:** three additions — an injection-pattern heuristic used as a signal (not a
  block, to avoid false positives), a canary token to detect system-prompt leaks, and
  metadata-only security-event logging. Sandboxing and human-in-the-loop were judged not
  applicable; specialised models went to the next-steps list.

### 2026-12-22 — English-only app

- **AI proposed:** write the review in the CV's language, since users copy rewritten
  bullets back into that CV.
- **I decided:** everything in English — UI, review and chat — because this is an app
  for English CVs. A non-English CV gets a warning but is still reviewed in English.
- **Why:** consistent product; the AI then showed the side benefits (fewer tokens,
  steadier quality across fallback models, an extra injection signal).

### 2026-12-22 — Database: my product direction instead of the AI's options

- **AI proposed:** if I wanted a database to show backend skills, use it for operational
  metrics (provider, latency, tokens) or a Redis quota tracker — data with no personal information.
- **I decided:** those stay as "if time remains" items, but the real direction for a
  database is mine: one account per user, storing a structured technical profile and
  the user's practice answers, so the app asks better, targeted interview questions over
  time instead of only calling the LLM. With privacy handled (opt-in, encryption,
  deletion, data minimisation).
- **Why:** the metrics database shows technique but adds little product value; a
  personalised interview coach is a product reason to store data at all.

### 2026-12-21 — Scope: keep rate-limit details out of the shared design phase

- **AI proposed:** detailed handling for "every provider out of quota" and "provider
  changed its endpoint", while we were still settling shared decisions.
- **I decided:** those details belong to the F4 feature design, done right before
  building F4. Now we only settle what several parts share.
- **Why:** keeps each phase focused; the AI was drifting into feature-level detail.
  The notes were kept as a draft in `docs/features/F4-reliability.md`.

### 2026-12-21 — Pushed for edge cases the AI had not covered

- **AI proposed:** a primary + fallback provider chain.
- **I asked:** what happens when every provider is out of quota, and what happens when
  providers change endpoints or retire models.
- **Result:** an aggregate `AIUnavailableError` with a reason, a `provider:model` chain
  in config, a `ProviderConfigError` that skips without retrying, response validation,
  and a daily smoke test.

### 2026-12-21 — Asked about load before accepting the streaming choice

- **AI proposed:** `fetch` POST + SSE-formatted streaming.
- **I asked:** how it performs with many users and other edge cases, before accepting.
- **Result:** found that the real bottleneck is AI quota, not transport, and added
  aborting the AI call on disconnect, stream timeouts, anti-buffering headers and
  history limits to the decision.

### 2026-12-21 — Kept the conversation across page refreshes

- **AI proposed:** keep the CV and chat in React state on the client; accept that a
  page refresh loses the conversation.
- **I pushed back:** I did not want refresh to lose the conversation.
- **Result:** `sessionStorage` — survives refresh, cleared automatically when the tab
  closes, still meets the brief's deletion requirement.

### 2026-12-21 — Stateless server instead of a long-running server on Render

- **AI proposed:** NestJS on Render free (in-memory CV store with a TTL, keep-alive ping
  and a "starting server" screen for cold starts), and leaned towards it.
- **I reasoned:** if the CV is only needed during a session and deleted on close, the
  server does not need to store anything, so it does not need to run continuously.
- **Result:** stateless server on Vercel (no cold start, no store, no delete endpoint),
  with session data in the browser.

### 2026-12-21 — React + NestJS instead of Next.js

- **AI proposed:** Next.js full-stack on Vercel (one app, fewer moving parts).
- **I decided:** React + NestJS, because I know them and have not used Next.js.
- **Why:** I must explain and change every line in the interview; familiarity matters
  more than the tool with the fewest parts.

### 2026-12-21 — General agent rules instead of a stack-specific CLAUDE.md

- **AI proposed:** a `CLAUDE.md` full of technical specifics (folder layout, libraries,
  Tailwind, Zod, provider class names) before the stack was decided.
- **I rejected it:** asked for general working rules only (test before push, all
  commands must work, small commits…), as bullet points I can extend.
- **Why:** the stack was not settled; technical rules would have pushed the agent
  towards choices I had not made.

### 2026-12-21 — The AI provider interface was my idea

- **I proposed:** one `AIProvider` interface that many models implement, instead of a
  separate config and code path per provider, to make fallback simple.
- **AI added:** all three free providers are OpenAI-compatible, so one adapter class
  covers them with different configs; fallback is a composite implementing the same interface.
