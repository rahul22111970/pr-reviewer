// Parse a unified diff (as returned by Bitbucket's PR diff endpoint) into
// per-file objects with new-file line numbers — so a finding the model anchors
// to a "+ line" maps back to a real line for an inline comment.

const FILE_RE = /^diff --git a\/(.+?) b\/(.+?)$/;
const HUNK_RE = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/;

// Skip files where line-level review adds no value.
const SKIP_RE = /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|\.min\.(js|css)$|\.svg$|\.png$|\.jpe?g$|\.gif$|\.ico$|\.lock$)/i;

export function parseDiff(diffText) {
  const files = [];
  let cur = null;
  let newLine = 0;
  let inHunk = false;

  const lines = diffText.split("\n");
  for (const line of lines) {
    const fm = line.match(FILE_RE);
    if (fm) {
      if (cur) files.push(cur);
      cur = { path: fm[2], binary: false, deleted: false, added: [], hunks: [] };
      inHunk = false;
      continue;
    }
    if (!cur) continue;

    if (line.startsWith("deleted file mode")) cur.deleted = true;
    if (line.startsWith("Binary files") || line.startsWith("GIT binary patch")) cur.binary = true;
    if (line.startsWith("rename to ")) cur.path = line.slice("rename to ".length).trim();
    if (line.startsWith("+++ b/")) cur.path = line.slice("+++ b/".length).trim();

    const hm = line.match(HUNK_RE);
    if (hm) {
      newLine = parseInt(hm[1], 10);
      inHunk = true;
      cur.hunks.push({ header: line, body: [] });
      continue;
    }
    if (!inHunk) continue;

    const tag = line[0];
    const text = line.slice(1);
    const hunk = cur.hunks[cur.hunks.length - 1];

    if (tag === "+") {
      cur.added.push({ line: newLine, text });
      hunk.body.push({ n: newLine, tag: "+", text });
      newLine++;
    } else if (tag === "-") {
      hunk.body.push({ n: null, tag: "-", text });
      // old-file line removed — new line number does not advance
    } else if (tag === " ") {
      hunk.body.push({ n: newLine, tag: " ", text });
      newLine++;
    } else if (tag === "\\") {
      // "\ No newline at end of file" — ignore
    }
  }
  if (cur) files.push(cur);

  return files
    .filter((f) => !f.binary && !f.deleted && f.added.length > 0 && !SKIP_RE.test(f.path));
}

// Render a hunk with explicit new-file line numbers, so the model can cite a
// precise line. Context lines are shown for grounding but only "+" lines are
// flagged as "NEW" (the only lines the PR introduces).
export function renderForModel(file) {
  const out = [];
  for (const h of file.hunks) {
    out.push(h.header);
    for (const row of h.body) {
      const num = row.n == null ? "    " : String(row.n).padStart(4, " ");
      const mark = row.tag === "+" ? "NEW " : row.tag === "-" ? "del " : "    ";
      out.push(`${num} ${mark}${row.tag} ${row.text}`);
    }
    out.push("");
  }
  return out.join("\n");
}
