# What I would do next

Ideas deliberately left out of scope, with the reason. This feeds the
"What I would do next" section of the README and the video.

Each entry: the idea, why it is not in this version, and how I would do it.

Order: first the "if time remains this week" items (in priority order), then the
longer-term product direction.

---

## If time remains this week (only after every required feature is done)

### 1. Shared quota tracking across serverless instances (Redis)

- **Idea:** remember that a provider has used up its daily quota, so every request
  skips it until the quota resets instead of trying it again first.
- **Why not now:** the server is stateless and serverless instances do not share memory.
  Skipping on a per-day 429 is fast enough for this project's traffic.
- **How:** store per-provider "exhausted until" timestamps in a small shared store
  (e.g. Upstash Redis, HTTP-based so it suits serverless), set when a per-day 429 is
  received, read before choosing a provider.
- **Then:** count our own requests and tokens per provider per day in the same store,
  and add `GET /api/usage` returning those totals (e.g. "Gemini: ~80% of today's
  requests used"). This allows proactive steps before the quota runs out. It stays
  an estimate: Gemini's quota is per project and can be used from elsewhere.
- **Why first:** it improves the scored "hard part" (reliability) directly.

### 2. Operational metrics store (no personal data)

- **Idea:** record one row per AI call — timestamp, provider, model, latency, tokens,
  outcome (success, 429 minute/day, timeout, fallback used). Never the CV or chat content.
  Optionally a small `/stats` page: fallback rate, average latency, tokens used today.
- **Why not now:** another service, secret, migration and tests; not required by the brief.
- **How:** a small free database (Postgres or Redis), written after each call, read by
  the stats page. Supports the stretch goal "show token usage and stay within the
  free tier's limits", and gives real numbers for the video.

---

## Product direction: accounts and a personalised interview coach

### Vision

Turn the one-off CV review into a coach that remembers the user. Each user has an
account. The app keeps a structured technical profile and the history of their
practice answers, so it can ask better, more targeted interview questions over time
instead of sending every request to the LLM from scratch.

### Why not now

- The brief requires deleting the CV when the user starts over or closes the chat.
  The server cannot reliably detect a closed tab, and a stored CV is personal data
  (see [../ARCHITECTURE.md](../ARCHITECTURE.md#decisions)).
- Accounts, access control and personal-data protection are a large feature outside
  the brief and the one-week timeline.

### What to store (data minimisation first)

| Data | Store? | Notes |
| --- | --- | --- |
| Account (email, auth id) | Yes | Via an auth provider; no passwords stored by us |
| Technical profile (skills, levels, years, roles, tech stack) | Yes, with consent | Extracted from the CV as structured fields; the user can view and edit it |
| Raw CV file / full CV text | No by default | Opt-in only, encrypted at rest, short retention; the profile is enough for most features |
| Contact details from the CV (phone, address) | No | Not needed for coaching |
| Practice questions asked | Yes | With topic, difficulty, skill tag |
| The user's answers | Yes, with consent | Encrypted at rest; the user can delete any answer |
| Evaluation of each answer (score per criterion, feedback) | Yes | Drives the next questions |
| Raw LLM prompts/responses | No | Only metadata (provider, tokens, latency) |

### Sketch of the data model

- `users` — id, auth_provider_id, created_at, consent flags and timestamps
- `profiles` — user_id, target_role, seniority, updated_at
- `profile_skills` — profile_id, skill, level, years, source (`cv` / `user_edit`)
- `practice_sessions` — id, user_id, started_at, target_role, job_description_id (optional)
- `questions` — id, session_id, skill_tag, topic, difficulty, text
- `answers` — id, question_id, content (encrypted), created_at
- `evaluations` — answer_id, criterion, score, feedback
- `skill_progress` — user_id, skill, rolling score, last_practised_at

### How stored data improves the questions (not "just call the LLM")

- **Target weak spots:** pick the next skill from `skill_progress` (lowest score,
  longest since last practice) instead of a random topic.
- **Adapt difficulty:** raise or lower difficulty based on recent scores per skill.
- **Avoid repeats:** skip questions the user has already answered well.
- **Spaced repetition:** bring back topics the user struggled with after a few days.
- **Question bank:** reuse good generated questions across users (de-identified),
  tagged by skill and difficulty; call the LLM only to fill gaps or to evaluate answers.
  Fewer LLM calls also means more headroom on free quotas.
- **Context-light prompts:** send the structured profile and a short progress summary
  instead of the full CV and full history, so prompts are smaller and cheaper.
- Later: semantic search over the question bank (e.g. Postgres + pgvector).

### Privacy and security requirements

- **Explicit opt-in** for each kind of stored data (profile, answers, raw CV), with a
  clear explanation in plain words. The app works without opting in (today's behaviour).
- **Data minimisation:** keep the structured profile, not the CV; never store contact details.
- **Encryption at rest** for answers and any stored CV text; TLS in transit.
- **Access control:** every query scoped to the signed-in user; tests that one user
  cannot read another user's data.
- **User controls:** view, edit and export all data; delete one item or the whole account
  (hard delete, including backups within a stated period).
- **Retention:** automatic deletion after a stated period of inactivity.
- **Logging:** never log CV text, answers or prompts; metadata only.
- **Third-party AI:** tell users that answers are sent to an AI provider for evaluation;
  prefer providers/plans that do not train on API data.
- **Compliance:** check Vietnam's personal-data protection rules, and GDPR if serving
  EU users, before launch.

### Tech notes

- Postgres (relational data, constraints, row-level scoping), reachable from serverless
  via connection pooling or an HTTP-based driver.
- NestJS: one module per area (`users`, `profiles`, `practice`), repositories behind
  interfaces so services stay testable with fakes, as with `AIProvider`.
- Migrations in the repo; CI runs them against a throwaway database.

---

## Abuse and quota protection

The chat can go off-topic under persistent attempts; the real cost is shared free quota
([../SECURITY.md](../SECURITY.md#known-limits)). Today only per-IP limits and input caps stop it.

- **Per-user accounts and quotas:** a daily AI budget per signed-in user instead of per IP,
  so one person cannot use up the shared quota by changing networks.
- **Bot protection:** a challenge (e.g. Cloudflare Turnstile) before the first AI request
  of a session, so scripts cannot drive the endpoints.
- **Topic classifier:** a small, cheap model labels each chat question on- or off-topic
  before the main call; off-topic questions get a fixed refusal and spend no main-model
  tokens. Measure false refusals with the live eval before turning it on.

## Stronger prompt-injection defence with specialised models

- **Idea:** run a dedicated injection-classifier model on the CV and chat questions
  before the main model, or fine-tune a model that only reviews CVs, so it treats the
  input as content by design rather than relying on the system prompt.
- **Why not now:** not possible on free tiers within a week; the current layered
  defence and tests cover the brief.
- **How:** add the classifier as a pre-check step behind the same interface (block or
  flag on a high score); for fine-tuning, build a labelled set of CVs and reviews,
  including poisoned CVs, and evaluate with the existing live eval.

## Support CVs in other languages (e.g. Vietnamese)

- **Idea:** review and chat in the CV's language, with a translated UI.
- **Why not now:** the app is English-only by decision. Other languages use more tokens
  for the same content (tighter per-minute limits on Groq), output quality varies between
  models in the fallback chain, and the injection tests use "output is always English"
  as one signal.
- **How:** reliable language detection, per-language prompts, measure token cost per
  language, check output quality of every model in the chain, translate the UI, and
  replace the language signal in the injection tests with other checks.

## Serve more users at the same time

- **Idea:** handle more than ~12–13 AI requests per minute and ~100 sessions per day.
- **Why not now:** the limit comes from the free AI quotas, not from the app or the
  hosting; the brief requires zero cost.
- **How:** move the primary provider to a paid tier, add more providers/models to the
  fallback chain, use the shared quota tracker, and queue requests with a
  "you're next" indicator instead of failing when every provider is busy.

## Tamper-proof chat history

- **Idea:** stop the client from editing or forging messages in the chat history it
  sends to the server.
- **Why not now:** the server is stateless and already validates the history and treats
  it as untrusted data, which is enough for this project.
- **How:** sign each assistant message on the server (HMAC) and verify the signatures
  on every request, or move the history to a server-side store (part of the
  accounts direction above).
