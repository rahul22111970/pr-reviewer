# pr-reviewer

**A PR reviewer that earns the right to comment.** It reads a Bitbucket Cloud
pull request, grounds itself in how *your* repo already writes code, drafts
candidate issues — then makes every one of them survive a panel of independent
skeptics before a single word reaches the PR.

Zero npm dependencies. Node 18+. Dry-run by default — it posts nothing until you
tell it to.

<!-- ──────────────────────────────────────────────────────────────────────── -->
<!-- DEMO: replace the line below with a real screenshot or GIF.               -->
<!-- Suggested: record a dry-run on a sample PR and drop the asset in docs/.   -->
<!-- ![pr-reviewer in action](docs/demo.gif)                                   -->
<!-- ──────────────────────────────────────────────────────────────────────── -->

> **[ Demo GIF / screenshot goes here — see `docs/demo.md` ]**

## Why this exists

Most automated reviewers fail the same way: they are *noisy*. They flag quote
style, suggest renames, re-explain your own code back to you, and raise
"what if the API returns null" on a field that can't be null. After the third
useless comment, every human on the team learns to scroll past the bot — and a
reviewer nobody reads is worse than no reviewer, because it adds friction while
catching nothing.

The expensive, valuable thing a senior reviewer does is **stay quiet** — and
then say exactly one sharp thing that saves a production incident. This tool is
built around that bar. Its entire architecture exists to answer one question
about each candidate comment: *would a senior dev actually change this?* If the
answer isn't a confident yes, the comment never ships.

It is trusted for what it *doesn't* say as much as for what it does.

## Features

- **Adversarial verification** — every candidate finding faces a panel of
  independent skeptics whose default verdict is *reject*. A comment posts only
  if a configurable majority confirm it. This is the precision engine (details
  below).
- **Pattern-grounded** — for each changed file it reads the full file plus
  sibling files from your local clone, so suggestions match *your* conventions
  (your hooks, your fetch wrapper, your error handling) instead of generic
  textbook advice.
- **A tight, opinionated rule set** — flags only correctness bugs, clear
  violations of your existing patterns, real security issues, and genuine
  maintainability hazards. Explicitly silent on formatting, naming, and anything
  the linter or type-checker already owns.
- **Dry-run first** — writes a local Markdown report and posts nothing by
  default. You flip to posting only once you trust its judgment.
- **Inline + summary comments** — when posting, it anchors each finding to the
  exact new line and adds a one-line PR summary.
- **Two ways to run** — a standalone REST tool (works from your laptop or a CI
  step, needs an Anthropic API key) *or* a Copilot prompt (uses your existing
  Copilot/Claude subscription, no API key).
- **Zero dependencies** — pure Node 18+ using global `fetch`. `cp .env.example
  .env`, fill it in, run. No `npm install`.

## Architecture

```
                         ┌─────────────────────────────────────────────┐
  Bitbucket PR  ──fetch──▶│  parse diff → ground in repo patterns       │
                         └───────────────────────┬─────────────────────┘
                                                 │
                                       ┌─────────▼─────────┐
                                       │   ANALYZE (1 call  │   candidate findings:
                                       │   per changed file)│   correctness · pattern
                                       └─────────┬─────────┘   security · maintainability
                                                 │
                            ╔════════════════════▼════════════════════╗
                            ║   VERIFY  (the differentiator)          ║
                            ║                                          ║
                            ║   each candidate ──▶ N skeptics, each    ║
                            ║   told to REFUTE it. Default = reject.   ║
                            ║   survives only on majority-confirm.     ║
                            ╚════════════════════╤════════════════════╝
                                                 │  survivors only
                                       ┌─────────▼─────────┐
                                       │  report  (dry-run) │
                                       │  OR post to the PR │
                                       └───────────────────┘
```

The **adversarial-verification + pattern-aware** design is the whole point.
Two ideas do the heavy lifting:

1. **Grounding makes suggestions specific.** A reviewer that only sees the diff
   gives generic advice. By reading the full file plus two sibling files from
   the same directory, the model can say "you reinvented `useFetch` from the
   file next door" instead of "consider extracting a hook."

2. **Adversarial verification makes it quiet.** Generating candidates is the
   easy, noisy part — any model will happily produce a dozen. The hard part is
   *killing the bad ones*. So each candidate is handed to several independent
   skeptic passes, each explicitly instructed to argue the comment is **not**
   worth posting (style, linter territory, speculation, "technically true but
   trivial" — all rejected). A finding survives only if a majority confirm it's
   a real problem a senior dev would change. Turning the dials up spends more
   tokens to buy more silence — which is exactly the trade you want.

### Code map

| File | Responsibility |
|---|---|
| `review.mjs` | CLI entry — parses args, runs the pipeline, writes the report |
| `src/pipeline.mjs` | Orchestration: fetch → parse → ground → analyze → verify → post |
| `src/bitbucket.mjs` | Minimal Bitbucket Cloud REST client (diff, comments) |
| `src/diff.mjs` | Unified-diff parser; maps findings to real new-file line numbers |
| `src/ground.mjs` | Reads the full file + sibling files for pattern-grounding |
| `src/llm.mjs` | Anthropic Messages client + the analyze and verify prompts |
| `src/rules.mjs` | The rule set — *what to flag* and *what to stay silent on* |
| `src/report.mjs` | Renders the Markdown report and the Bitbucket comment bodies |
| `src/config.mjs` | Tiny `.env` loader + config validation (no deps) |
| `copilot/` | The Copilot-mode prompt and its usage guide |

## Quickstart

### Mode A — API (standalone REST tool)

Best for CI, or running headless from your laptop. Needs an Anthropic API key.

```bash
git clone <your-fork-url> && cd pr-reviewer
cp .env.example .env
# edit .env — at minimum: BITBUCKET_WORKSPACE, BITBUCKET_REPO, auth,
# ANTHROPIC_API_KEY, and (recommended) REPO_PATH to your local clone.

node review.mjs 1423          # dry-run: writes reviews/PR-1423.md, posts NOTHING
node review.mjs 1423 --post   # post inline comments + a summary to the PR
node review.mjs 1423 --dry    # force dry-run even if DRY_RUN=false in .env
```

Start in dry-run. Read `reviews/PR-<id>.md`. Once you trust its judgment on a
handful of real PRs, run with `--post` (or set `DRY_RUN=false`). For an even
quieter bar, raise `VERIFY_CONFIRM` to `3` with `VERIFY_PASSES` `4–5`.

### Mode B — Copilot (no API key)

Best if you already pay for GitHub Copilot and want to use its Claude models as
the brain. Nothing posts automatically — you read the review in chat and add the
comments you agree with yourself.

```bash
# in your work repo, save the prompt:
mkdir -p .github/prompts
cp /path/to/pr-reviewer/copilot/review-pr.prompt.md .github/prompts/

# check out the PR branch, then in VS Code:
#   1. pick a Claude model in Copilot Chat's model picker
#   2. run  /review-pr
```

Full walkthrough (including the paste-the-diff fallback for older Copilot
versions): **[`copilot/USAGE.md`](copilot/USAGE.md)**.

> Copilot mode is single-pass — the prompt makes one model argue against its own
> findings before showing you, so it stays quiet, but it isn't the N independent
> skeptics the API mode runs. Treat it as a sharp first pass.

## Configuration reference

All config lives in `.env` (copy from `.env.example`). The loader is a tiny
zero-dependency parser, so no `npm install` is needed.

| Key | Required | Default | What |
|---|---|---|---|
| `BITBUCKET_WORKSPACE` | yes | — | from `bitbucket.org/<workspace>/<repo>` |
| `BITBUCKET_REPO` | yes | — | the repo slug |
| `BITBUCKET_USER` | one of* | — | your Bitbucket username (with app password) |
| `BITBUCKET_APP_PASSWORD` | one of* | — | app password with **Pull requests: read + write** |
| `BITBUCKET_TOKEN` | one of* | — | *or* a repo/workspace access token (used instead of the app password) |
| `ANTHROPIC_API_KEY` | yes (Mode A) | — | your Anthropic key |
| `MODEL` | no | `claude-sonnet-4-6` | the reviewing model (the volume pass) |
| `VERIFY_MODEL` | no | = `MODEL` | the skeptic model; bump to a stronger model for max precision |
| `REPO_PATH` | recommended | — | absolute path to your local clone — enables pattern-grounding |
| `DRY_RUN` | no | `true` | `true` writes a report and posts nothing; `false` posts |
| `VERIFY_PASSES` | no | `3` | how many skeptics judge each candidate |
| `VERIFY_CONFIRM` | no | `2` | how many must confirm for a finding to survive |

\* Provide **either** `BITBUCKET_TOKEN` **or** the `BITBUCKET_USER` +
`BITBUCKET_APP_PASSWORD` pair. If a token is set, it's used.

**The precision dial:** `VERIFY_PASSES` and `VERIFY_CONFIRM` trade tokens for
silence. `4` passes needing `3` confirms is much quieter (and more expensive)
than the `3`/`2` default. This is the right place to spend spare budget.

## How it works

1. **Fetch** — pull the PR metadata and its raw unified diff from Bitbucket.
2. **Parse** — split the diff per file, tracking new-file line numbers so a
   finding can be anchored to a real inline-comment line. Lockfiles, images,
   minified, and binary files are skipped.
3. **Ground** — for each changed file, read the full file plus up to two sibling
   files of the same type from the same directory (from `REPO_PATH`). Without a
   local clone it degrades gracefully to diff-only review.
4. **Analyze** — one model call per file produces candidate findings as
   structured JSON, constrained by the rule set in `src/rules.mjs`.
5. **Verify** — each candidate faces `VERIFY_PASSES` independent skeptic calls,
   each told to refute it. It survives only if at least `VERIFY_CONFIRM`
   confirm. This is what keeps the output quiet.
6. **Report or post** — in dry-run, write `reviews/PR-<id>.md` and post nothing.
   With `--post`, place each surviving finding as an inline comment plus a short
   PR-level summary.

## Limitations (honest)

- **It reviews the diff — it doesn't run anything.** No build, tests, or
  type-checker. Keep ESLint / Prettier / `tsc` in CI; this complements them, it
  does not replace them.
- **Tuned for front-end / React.** The rule set leans heavily on React-specific
  bug classes (stale closures, effect cleanup, hook rules, keys). It's useful on
  other code but sharpest on React/TypeScript front-ends. Editing `src/rules.mjs`
  retargets it.
- **Inline anchors land on new (`+`) lines only** — the lines the PR introduces.
  Comments on deleted or pure-context lines aren't posted.
- **Grounding needs a checked-out clone.** `REPO_PATH` should be on (roughly)
  the PR's branch. Without it the reviewer still works, just less precisely.
- **It is not infallible.** Adversarial verification raises precision sharply but
  doesn't make the model omniscient. Treat it as a sharp, tireless first
  reviewer — not a gate that replaces human judgment.
- **Bitbucket Cloud only** for posting. The REST client is isolated in
  `src/bitbucket.mjs`, so a GitHub/GitLab adapter is a contained change.

## Roadmap / ideas

- GitHub and GitLab adapters behind the same engine (swap `src/bitbucket.mjs`).
- A GitHub Action / Bitbucket Pipe wrapper for drop-in CI use.
- Configurable rule packs (`rules/react.mjs`, `rules/node.mjs`, `rules/go.mjs`)
  selectable per repo so the tool isn't front-end-only.
- Prompt-cache the grounded context across passes to cut token cost.
- A `--changed-since <ref>` mode to review a local branch with no PR yet.
- Optional cost report (tokens / $ per review) printed alongside the summary.
- Pluggable model providers behind `src/llm.mjs`.

Contributions toward any of these are very welcome — see
[CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Rahul Pareek 2026.
