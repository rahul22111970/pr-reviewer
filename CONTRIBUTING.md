# Contributing to pr-reviewer

Thanks for taking the time to contribute. This is a small, dependency-free tool,
and the goal is to keep it that way: sharp, quiet, and easy to read end-to-end.

## Guiding principles

- **Precision over volume.** Every change to the rule set or prompts should make
  the reviewer *more trustworthy*, not chattier. The bar for any new "thing to
  flag" is: would a senior dev actually change this on a real PR?
- **Zero runtime dependencies.** The tool runs on plain Node 18+ with global
  `fetch`. Please don't add npm packages without a strong reason and discussion.
- **Readable end-to-end.** Someone should be able to read every `src/*.mjs` file
  in one sitting. Prefer clarity over cleverness.

## Prerequisites

- Node.js **18 or newer** (it uses the global `fetch`).
- A Bitbucket Cloud account with a repo you can test against, and either an
  app password (**Pull requests: read + write**) or an access token.
- An Anthropic API key (for Mode A), or GitHub Copilot with a Claude model
  (for Mode B).

## Setup

```bash
git clone <your-fork-url>
cd pr-reviewer
cp .env.example .env
# fill in .env — see the configuration reference in README.md
```

No `npm install` is needed — there are no dependencies.

## Running locally

Always develop against **dry-run** so you never post test noise to a real PR:

```bash
node review.mjs <PR_ID>         # dry-run; writes reviews/PR-<id>.md, posts nothing
node review.mjs <PR_ID> --dry   # force dry-run even if DRY_RUN=false
```

Inspect `reviews/PR-<id>.md` to see what the change produced. Only use `--post`
against a throwaway PR you own.

## Making a change

1. **Fork** the repo and create a branch: `git checkout -b feat/short-name`.
2. Keep changes focused — one logical change per PR.
3. Match the existing style: small modules, clear comments explaining *why*,
   no new dependencies.
4. If you touch the **rule set** (`src/rules.mjs`) or the **prompts**
   (`src/llm.mjs`, `copilot/review-pr.prompt.md`), include a short note in your
   PR describing the bug class you're adding/removing and why it clears the
   "a senior dev would change this" bar. A before/after example from a real
   (sanitized) diff is the most persuasive thing you can attach.
5. **Verify it still runs** end-to-end in dry-run on at least one PR.
6. Make sure no secrets are committed — your real `.env` is gitignored; never
   paste keys, tokens, or internal URLs into code, tests, or examples.

## Submitting

- Open a pull request against `main` with a clear title and description.
- Explain *what* changed and *why*, and how you verified it.
- Be ready to discuss trade-offs — especially anything that could make the
  reviewer noisier.

## Good first contributions

See the **Roadmap / ideas** section in the README. GitHub/GitLab adapters,
configurable rule packs, and a CI wrapper are all well-scoped starting points.

## Reporting bugs / ideas

Open an issue. For a bug, include: the (sanitized) diff or scenario, what the
reviewer did, and what you expected. For a feature, describe the use case before
the implementation.

By contributing, you agree that your contributions are licensed under the
project's [MIT License](LICENSE).
