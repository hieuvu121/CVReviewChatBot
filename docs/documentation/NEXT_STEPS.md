# What I would do next

Direction: turn a one-off AI CV review into a personal coach that knows each user and checks
that they really understand what their CV says. The review is the starting point, not the
product.

Each entry: the idea, why it is not in this version, and how I would build it.

---

## 1. User accounts and a database

- **Idea:** users sign in, and the app stores their data in a database, so their CV
  profile, reviews and practice history are there next time.
- **Why not now:** the brief requires deleting the CV when the user starts over or closes the
  chat, and the app has no accounts. Storing personal data needs consent, access control and
  deletion built in from the start.
- **How:**
  - Sign-in through an auth provider (no passwords stored by us).
  - Postgres, reachable from serverless through connection pooling or an HTTP driver.
  - NestJS modules (`users`, `profiles`, `practice`) with repositories behind interfaces,
    so services stay testable with fakes, as `AIProvider` is today.
  - Migrations in the repo; CI runs them against a throwaway database.

## 2. A profile for each user, built from the review

- **Idea:** after the first review, each user gets their own profile. Every later review,
  chat answer and practice question uses it, so the advice gets more personal over time.
- **Why not now:** needs item 1.
- **What the profile holds:**
  - target role and seniority;
  - skills, each with a level and its source (CV, GitHub, practice answers);
  - the fixes from past reviews and whether they were done;
  - weak spots found in practice.
- **How it personalises:**
  - The next review compares with the last one ("you added numbers to 2 of 3 bullets").
  - The chat gets the profile and a short progress summary instead of the whole history:
    smaller, cheaper prompts.
  - Practice questions target the weakest and least recently practised skills.

## 3. A pipeline that checks the user understands their own CV

What makes this more than an AI that reviews CVs: it checks the claims in the CV against real
work, and asks questions that both help the user revise and show whether they understand what
they wrote.

1. **Extract claims from the CV** as structured data: project, technology, what the user
   says they did ("built the order API in NestJS"), and any GitHub link.
2. **Pull the user's GitHub repositories:** the user connects GitHub with read-only access and
   chooses repositories. The app downloads a snapshot through the GitHub API and **never runs
   the code**.
3. **Build a tree of each repository:** folders, files, modules and functions (parsed with
   tree-sitter), plus the stack detected from manifests and imports (`package.json`,
   `requirements.txt`…).
4. **Link claims to evidence:** map each CV claim to the parts of the tree that support it.
   Claims with no evidence are marked "not found in code", never "false".
5. **Generate questions grounded in the code**, at three levels:
   - recall: what the code does;
   - explain: why it is written this way;
   - extend: how they would change it.

   Example: "In `orders/payment.service.ts` the payment call is retried. Why this delay, and
   what happens if the second try also fails?"
6. **Evaluate answers** against the code with a rubric. The results update the profile:
   verified skills, weak spots, and topics to bring back later (spaced repetition).

- **Why not now:** needs items 1 and 2, GitHub OAuth, a parser, and far more AI calls than the
  free tiers allow.
- **Safety:**
  - Repository content is untrusted input, like the CV: comments and READMEs can hold prompt
    injection. It goes through the same delimiters, rules and output validation.
  - Size limits on repositories and files.
  - Only the relevant code is sent to the model (retrieval over the tree), never a whole
    repository.
- **Measure before trusting it:** a labelled set of CVs with repositories, to check that
  claim-to-code links are right and that questions stay grounded in real code.

## Privacy rules for all of the above

- **Opt-in for each kind of data:** profile, GitHub access and practice answers. Without
  opting in, the app works as it does today.
- **Keep as little as possible:**
  - Keep the structured profile, not the raw CV.
  - Never store contact details.
  - Store the GitHub token with the smallest scope, encrypted.
- **Access and deletion:**
  - Every query is scoped to the signed-in user, with tests that one user cannot read
    another's data.
  - Users can view, export and delete any item, or their whole account.
- **Logs:** never log CV text, code or answers; metadata only.
