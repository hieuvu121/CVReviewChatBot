# CLAUDE.md

Rules for any AI agent working in this repo. Read this file at the start of every session.

## Project docs

- `docs/design/REQUIREMENTS.md` — the fixed spec. Read it before any feature work.
- `docs/design/DECISIONS.md` — settled decisions. Follow them; do not reverse one without asking.
- `docs/design/API.md` — the API contract. Any change to an endpoint, payload or error must update this file and the shared schemas together.
- `docs/design/features/*.md` — the design for one feature. Read the relevant one before working on that feature.
- `docs/documentation/NEXT_STEPS.md` — ideas deliberately out of scope. Do not build them unless the owner asks.
- `docs/documentation/AI_USAGE.md` — log of AI tools used and AI output the owner changed or rejected.
- `docs/documentation/notes/` — drafts and working notes. Not settled; `docs/design/` wins on any conflict.
- If a task conflicts with these docs, stop and ask.

## Working style

Work in small steps, one at a time:

1. **Plan first.** Before writing code for any step, propose a plan: the files you will
   create or change, dependencies you will add, and tests you will write. Wait for the
   owner's approval.
2. **Do only the approved step, then stop.** Never start the next step on your own.
3. **Explain.** Say in plain words what changed and why, and list the commands the owner
   should run to check it.

Rules for every step:

- One purpose per step, describable in one sentence. About 300 changed lines or fewer,
  not counting lockfiles and generated files. If a step grows bigger, stop and propose a split.
- Never generate a whole feature in one go.
- A feature needs its design in `docs/design/features/` before any code. If it is missing, stop
  and ask. (Project setup steps do not need one.)
- The owner must be able to explain every line. Prefer simple, readable code over clever code.
- If something is unclear, ask before guessing.
- Do not change code unrelated to the current step. Do not mix a refactor with a feature,
  and do not add extras "while you're at it".
- Do not add a new dependency without asking first.

## Before every commit / push

- Run lint, typecheck and all tests locally. All of them must pass.
- Make sure the app still builds and starts.
- Make sure every documented command (install, dev, build, test…) still works.
- Never push code that breaks CI.
- Never skip, disable or weaken a test or lint rule just to make it pass. Fix the cause or ask.

## Testing

- New logic comes with tests in the same commit.
- When fixing a bug, add a test that would have caught it.
- Tests must not call real external services or need real API keys.
- Update tests when behaviour changes. Never delete a failing test without asking.
- For frontend and UI/UX logic, test directly in the browser with Playwright, on both laptop and mobile layouts.

## Security and privacy

- Never commit secrets, API keys or `.env` files.
- When adding an environment variable, update `.env.example` (name only, no value).
- Never send secrets to the browser.
- Never log user data or personal information.
- Treat all user-provided content as untrusted input.

## Code quality

- Keep functions and files small, with one responsibility each.
- Use clear names; avoid abbreviations.
- No dead code, commented-out code or leftover debug logs.
- Handle errors explicitly. Never swallow an error silently.
- Follow the existing patterns and conventions in the codebase.
- Keep TypeScript strict. Avoid `any` and `@ts-ignore`.

## UI

- Check every UI change on a small phone screen and on desktop.
- Every interactive element must be usable with the keyboard and show a visible focus state.
- Every async view has loading, success and error states.

## Git

- One branch per step (e.g. `feat/api-health`, `chore/ci`). Never commit directly to `main`;
  changes reach `main` only through a pull request with green CI.
- Do not commit or push until the owner has reviewed the diff and asks you to.
- Small commits, one purpose each. Every commit builds and passes tests; no
  work-in-progress commits.
- Commit messages follow Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`,
  `chore:`, `refactor:`.
- Do not rewrite history on shared branches. Do not force-push to `main`.

## Documentation

- Update the README when setup steps, commands or architecture change.
- Record technical decisions and their trade-offs in the README as they are made.
- When the owner rejects or fixes AI-generated code, add a short note to `docs/documentation/AI_USAGE.md` right away.

## Definition of done

- [ ] Only the approved step; nothing extra
- [ ] Change is small and explained, with the commands to check it
- [ ] Owner has reviewed the diff before commit
- [ ] Lint, typecheck, tests and build pass locally
- [ ] Tests added or updated
- [ ] No secrets or user data committed or logged
- [ ] Docs updated if needed
