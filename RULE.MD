# CLAUDE.md

Rules for any AI agent working in this repo. Read this file at the start of every session.

## Working style

- Make one small, focused change at a time. Never generate a whole feature in one go.
- After each change, explain in plain words what changed and why.
- If something is unclear, ask before guessing.
- Propose a plan before large or risky changes, and wait for approval.
- Do not change code unrelated to the current task.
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
- With Frontend and UI/UX logic, use playwright to test directly on browser, ensure working for both laptop and mobile layout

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

- Commit after finish each small parts with clear, meaningful english comment for reverse and traceable
- Work on a branch and merge into `main` through a pull request.
- Do not rewrite history on shared branches. Do not force-push to `main`.

## Documentation

- Update the README when setup steps, commands or architecture change.
- Record technical decisions and their trade-offs in the README as they are made.
- When the owner rejects or fixes AI-generated code, add a short note to `AI_USAGE.md` right away.

## Definition of done

- [ ] Change is small and explained
- [ ] Lint, typecheck, tests and build pass locally
- [ ] Tests added or updated
- [ ] No secrets or user data committed or logged
- [ ] Docs updated if needed