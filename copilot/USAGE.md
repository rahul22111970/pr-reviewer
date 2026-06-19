# Using the reviewer through GitHub Copilot (no API token)

The brain is Copilot (set it to a Claude/Opus model). You run a saved prompt in
VS Code's Copilot Chat against the PR branch. Nothing is posted automatically —
you read the review and add the comments in Bitbucket yourself.

## One-time setup
1. In your **work repo**, create the folder `.github/prompts/`.
2. Copy `review-pr.prompt.md` (this folder) into it:
   `.github/prompts/review-pr.prompt.md`.
   - Don't want to commit it? Add `.github/prompts/` to your local `.git/info/exclude`
     — it stays on your machine and isn't part of any PR.
3. In VS Code: open Copilot Chat, and in the model picker at the bottom choose a
   **Claude** model (e.g. Claude Opus).

## Reviewing a PR
1. Check out the PR's branch locally and pull it:
   ```bash
   git fetch
   git checkout <pr-branch-name>
   git pull
   ```
2. Open Copilot Chat and run the prompt:
   - Type `/review-pr` and send. (Agent mode will run `git diff` and read sibling
     files itself; if it asks for the target branch, tell it e.g. `main`.)
3. Read the review in chat. Add the comments you agree with on the PR in Bitbucket.

## If `/review-pr` isn't available in your Copilot version
Use the paste method — works in any Copilot Chat:
1. Dump the diff to your clipboard:
   ```bash
   git fetch
   git diff origin/main...HEAD | pbcopy        # change main to the PR's target branch
   ```
2. Open `review-pr.prompt.md`, copy everything **below** the `---` front-matter.
3. Paste that into Copilot Chat, press Enter, then paste the diff under it and send.

## Notes
- Set the chat model to **Claude/Opus** for the best judgment — that's the whole point.
- Pattern-grounding works because Copilot can see your open workspace; keep the repo
  open in VS Code so it can read sibling files.
- This is single-pass: the prompt makes Copilot argue against each finding and drop
  the weak ones before showing you, so it stays quiet — but it's one model, not the
  3 independent skeptics the API tool used. Treat its output as a sharp first pass.
- It never edits files; it only outputs a review for you to act on.
