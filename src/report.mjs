// Render the dry-run review as Markdown (written to ./reviews/PR-<id>.md) and
// build the text bodies used for the actual Bitbucket comments when posting.

const SEV_ORDER = { high: 0, medium: 1, low: 2 };
const SEV_BADGE = { high: "🔴 HIGH", medium: "🟡 MED", low: "🔵 LOW" };

export function inlineCommentBody(f) {
  const lines = [];
  lines.push(`**${SEV_BADGE[f.severity]} · ${f.category}** — ${f.title}`);
  lines.push("");
  lines.push(f.explanation);
  if (f.suggestion) {
    lines.push("");
    lines.push(`**Suggestion:** ${f.suggestion}`);
  }
  lines.push("");
  lines.push(`_${f.confirms}/${f.passes} reviewers confirmed this is worth raising._`);
  return lines.join("\n");
}

export function summaryCommentBody(pr, findings) {
  const counts = { high: 0, medium: 0, low: 0 };
  findings.forEach((f) => { counts[f.severity]++; });
  const lines = [];
  lines.push(`### Automated review — ${findings.length} comment${findings.length === 1 ? "" : "s"}`);
  lines.push("");
  lines.push(`🔴 ${counts.high} high · 🟡 ${counts.medium} medium · 🔵 ${counts.low} low`);
  lines.push("");
  if (!findings.length) {
    lines.push("No blocking issues found that cleared the confidence bar. Nice work.");
  } else {
    lines.push("Each comment survived multiple independent skeptic passes before posting. Style, formatting, and lint-owned nits were deliberately skipped.");
  }
  return lines.join("\n");
}

export function renderReport(pr, findings, meta) {
  const L = [];
  L.push(`# PR Review — #${pr.id}: ${pr.title || "(untitled)"}`);
  L.push("");
  L.push(`- **Branch:** \`${pr?.source?.branch?.name || "?"}\` → \`${pr?.destination?.branch?.name || "?"}\``);
  L.push(`- **Author:** ${pr?.author?.display_name || "?"}`);
  L.push(`- **Mode:** ${meta.dryRun ? "DRY RUN (nothing posted)" : "POSTED to Bitbucket"}`);
  L.push(`- **Model:** ${meta.model} (verify: ${meta.verifyModel}, ${meta.verifyPasses} passes / need ${meta.verifyConfirm})`);
  L.push(`- **Scanned:** ${meta.filesScanned} file(s) · **candidates:** ${meta.candidates} · **survived:** ${findings.length}`);
  L.push("");

  if (!findings.length) {
    L.push("> No issues cleared the confidence bar. Either the change is clean, or every candidate was a style/lint nit that was correctly suppressed.");
    L.push("");
    return L.join("\n");
  }

  const byFile = new Map();
  for (const f of findings) {
    if (!byFile.has(f.path)) byFile.set(f.path, []);
    byFile.get(f.path).push(f);
  }

  for (const [path, fs] of byFile) {
    fs.sort((a, b) => (SEV_ORDER[a.severity] - SEV_ORDER[b.severity]) || a.line - b.line);
    L.push(`## \`${path}\``);
    L.push("");
    for (const f of fs) {
      L.push(`### ${SEV_BADGE[f.severity]} · line ${f.line} · ${f.category} — ${f.title}`);
      L.push("");
      L.push(f.explanation);
      if (f.suggestion) {
        L.push("");
        L.push(`**Suggestion:** ${f.suggestion}`);
      }
      L.push("");
      L.push(`<sub>confidence ${f.confidence.toFixed(2)} · confirmed by ${f.confirms}/${f.passes} skeptics</sub>`);
      L.push("");
    }
  }
  return L.join("\n");
}
