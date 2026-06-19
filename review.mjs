#!/usr/bin/env node
// CLI entry. Usage:
//   node review.mjs <PR_ID>            review a PR (dry-run by default)
//   node review.mjs <PR_ID> --post     post comments to Bitbucket (overrides DRY_RUN)
//   node review.mjs <PR_ID> --dry      force dry-run regardless of .env

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { config, assertConfig } from "./src/config.mjs";
import { review } from "./src/pipeline.mjs";
import { renderReport } from "./src/report.mjs";

async function main() {
  const args = process.argv.slice(2);
  const prId = args.find((a) => /^\d+$/.test(a));
  if (!prId) {
    console.error("Usage: node review.mjs <PR_ID> [--post | --dry]");
    process.exit(1);
  }
  if (args.includes("--post")) config.dryRun = false;
  if (args.includes("--dry")) config.dryRun = true;

  try {
    assertConfig();
  } catch (e) {
    console.error("\n" + e.message + "\n");
    process.exit(1);
  }

  const { pr, findings, meta } = await review(prId);

  const report = renderReport(pr, findings, meta);
  const dir = join(config.root, "reviews");
  mkdirSync(dir, { recursive: true });
  const out = join(dir, `PR-${prId}.md`);
  writeFileSync(out, report, "utf8");

  console.log(`\n${"─".repeat(60)}`);
  console.log(`✔ ${findings.length} finding(s) after verification.`);
  console.log(`  Report: ${out}`);
  if (meta.dryRun) {
    console.log(`  DRY RUN — nothing was posted. Re-run with --post (or DRY_RUN=false) when you trust it.`);
  } else {
    console.log(`  POSTED to PR #${prId}.`);
  }
}

main().catch((e) => {
  console.error("\nReview failed:", e.message);
  process.exit(1);
});
