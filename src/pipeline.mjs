// The review pipeline: fetch -> parse -> ground -> analyze -> adversarially
// verify -> (report | post). The verification stage is the precision engine:
// each candidate must be confirmed by a majority of independent skeptics whose
// instinct is to reject. That is the "think hard before commenting" guarantee.

import { config } from "./config.mjs";
import { getPullRequest, getDiff, postInlineComment, postSummaryComment } from "./bitbucket.mjs";
import { parseDiff, renderForModel } from "./diff.mjs";
import { groundFile } from "./ground.mjs";
import { analyzeFile, verifyFinding } from "./llm.mjs";
import { inlineCommentBody, summaryCommentBody } from "./report.mjs";

const log = (...a) => console.log(...a);

// Run an array of async thunks with bounded concurrency.
async function pool(items, limit, worker) {
  const out = new Array(items.length);
  let i = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return out;
}

export async function review(prId) {
  log(`\n▶ Fetching PR #${prId} …`);
  const pr = await getPullRequest(prId);
  const diffText = await getDiff(prId);

  const files = parseDiff(diffText);
  log(`  ${files.length} reviewable file(s): ${files.map((f) => f.path).join(", ") || "(none)"}`);
  if (!files.length) {
    return { pr, findings: [], meta: blankMeta() };
  }

  // 1) ANALYZE — one call per file, grounded in repo patterns. Concurrency-limited.
  log(`\n▶ Analyzing (model: ${config.model}) …`);
  const prepared = files.map((f) => ({ file: f, rendered: renderForModel(f), ...groundFile(f.path) }));
  const candidateLists = await pool(prepared, 4, async (p) => {
    try {
      const found = await analyzeFile({
        path: p.file.path,
        rendered: p.rendered,
        fileText: p.fileText,
        siblings: p.siblings,
      });
      log(`  ${p.file.path}: ${found.length} candidate(s)`);
      return found.map((f) => ({ ...f, _ctx: { path: p.file.path, rendered: p.rendered, fileText: p.fileText } }));
    } catch (e) {
      log(`  ! ${p.file.path}: analyze failed — ${e.message}`);
      return [];
    }
  });
  const candidates = candidateLists.flat();
  log(`  ${candidates.length} total candidate(s)`);

  // 2) VERIFY — each candidate faces N skeptics; survives on majority-confirm.
  log(`\n▶ Verifying (${config.verifyPasses} skeptics each, need ${config.verifyConfirm}, model: ${config.verifyModel}) …`);
  const verified = await pool(candidates, 4, async (cand) => {
    const votes = await pool(
      Array.from({ length: config.verifyPasses }, (_, k) => k),
      config.verifyPasses,
      async () => {
        try { return await verifyFinding(cand, cand._ctx); }
        catch (e) { return { verdict: "reject", reason: "verify error: " + e.message }; }
      }
    );
    const confirms = votes.filter((v) => v.verdict === "confirm").length;
    const survived = confirms >= config.verifyConfirm;
    log(`  ${survived ? "✓" : "✗"} ${cand.path}:${cand.line} ${cand.title} (${confirms}/${config.verifyPasses})`);
    return { ...cand, confirms, passes: config.verifyPasses, survived };
  });

  const findings = verified
    .filter((f) => f.survived)
    .map(({ _ctx, survived, ...f }) => f);

  const meta = {
    dryRun: config.dryRun,
    model: config.model,
    verifyModel: config.verifyModel,
    verifyPasses: config.verifyPasses,
    verifyConfirm: config.verifyConfirm,
    filesScanned: files.length,
    candidates: candidates.length,
  };

  // 3) POST (only when explicitly enabled).
  if (!config.dryRun && findings.length) {
    log(`\n▶ Posting ${findings.length} inline comment(s) to PR #${prId} …`);
    for (const f of findings) {
      try {
        await postInlineComment(prId, { path: f.path, line: f.line, text: inlineCommentBody(f) });
        log(`  posted ${f.path}:${f.line}`);
      } catch (e) {
        log(`  ! failed ${f.path}:${f.line} — ${e.message}`);
      }
    }
    try {
      await postSummaryComment(prId, summaryCommentBody(pr, findings));
      log(`  posted summary`);
    } catch (e) {
      log(`  ! summary failed — ${e.message}`);
    }
  }

  return { pr, findings, meta };
}

function blankMeta() {
  return {
    dryRun: config.dryRun, model: config.model, verifyModel: config.verifyModel,
    verifyPasses: config.verifyPasses, verifyConfirm: config.verifyConfirm,
    filesScanned: 0, candidates: 0,
  };
}
