// Pattern-grounding: read the full changed file + a couple of sibling files
// from the local clone, so the reviewer's suggestions match how THIS repo
// already does things (imports, hooks, error handling, naming) instead of
// generic textbook advice. Best-effort: if REPO_PATH is unset or a file is
// missing, we degrade gracefully to diff-only review.

import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, extname, basename } from "node:path";
import { config } from "./config.mjs";

const MAX_FILE = 16000;   // chars of the changed file to include
const MAX_SIBLING = 6000; // chars per sibling
const CODE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".vue", ".mjs", ".cjs"]);

function safeRead(abs, cap) {
  try {
    const s = readFileSync(abs, "utf8");
    return s.length > cap ? s.slice(0, cap) + "\n/* …truncated… */" : s;
  } catch {
    return null;
  }
}

export function groundFile(relPath) {
  if (!config.repoPath) return { fileText: null, siblings: [] };

  const abs = join(config.repoPath, relPath);
  const fileText = existsSync(abs) ? safeRead(abs, MAX_FILE) : null;

  // Two sibling files from the same directory, same extension — the local
  // convention the change should imitate.
  const siblings = [];
  try {
    const dir = dirname(abs);
    const ext = extname(relPath);
    if (CODE_EXT.has(ext) && existsSync(dir)) {
      const here = basename(abs);
      const peers = readdirSync(dir)
        .filter((f) => f !== here && extname(f) === ext)
        .filter((f) => {
          try { return statSync(join(dir, f)).isFile(); } catch { return false; }
        })
        .slice(0, 2);
      for (const p of peers) {
        const t = safeRead(join(dir, p), MAX_SIBLING);
        if (t) siblings.push({ name: p, text: t });
      }
    }
  } catch { /* ignore */ }

  return { fileText, siblings };
}
