# Demo asset placeholder

The README references a demo GIF/screenshot at `docs/demo.gif`. Drop the real
asset here and uncomment the image line in `README.md`.

## How to capture a good demo

1. Pick a small, real (or sample) PR with one or two genuine bugs.
2. Run a dry-run so nothing posts:

   ```bash
   node review.mjs <PR_ID>
   ```

3. Record the terminal as it streams the pipeline stages
   (`Fetching → Analyzing → Verifying`) and shows the
   `N finding(s) after verification` summary.
4. Optionally, also screenshot the generated `reviews/PR-<id>.md` so viewers see
   the actual review output, and/or an inline comment on the PR after `--post`.
5. Save the result as `docs/demo.gif` (or `.png`) and update `README.md`.

Tools that work well: [asciinema](https://asciinema.org/) +
[agg](https://github.com/asciinema/agg) for terminal GIFs, or any screen
recorder. Keep it under ~10 seconds and a few MB.

> Make sure no real keys, tokens, internal URLs, or private code appear in the
> captured frames before committing the asset.
