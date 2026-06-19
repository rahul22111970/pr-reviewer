// Loads + validates configuration from environment / .env file.
// No npm deps: a tiny .env parser so `node review.mjs` works after a plain
// `cp .env.example .env` with no `npm install`.

import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");

function loadDotEnv() {
  const path = join(ROOT, ".env");
  if (!existsSync(path)) return;
  const text = readFileSync(path, "utf8");
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadDotEnv();

const bool = (v, dflt) => (v == null ? dflt : /^(1|true|yes|on)$/i.test(String(v).trim()));
const int = (v, dflt) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : dflt);

export const config = {
  workspace: process.env.BITBUCKET_WORKSPACE,
  repo: process.env.BITBUCKET_REPO,
  bbUser: process.env.BITBUCKET_USER,
  bbAppPassword: process.env.BITBUCKET_APP_PASSWORD,
  bbToken: process.env.BITBUCKET_TOKEN,

  anthropicKey: process.env.ANTHROPIC_API_KEY,
  model: process.env.MODEL || "claude-sonnet-4-6",
  verifyModel: process.env.VERIFY_MODEL || process.env.MODEL || "claude-sonnet-4-6",

  dryRun: bool(process.env.DRY_RUN, true),
  repoPath: process.env.REPO_PATH && process.env.REPO_PATH.startsWith("/") ? process.env.REPO_PATH : "",
  verifyPasses: int(process.env.VERIFY_PASSES, 3),
  verifyConfirm: int(process.env.VERIFY_CONFIRM, 2),
  root: ROOT,
};

export function assertConfig() {
  const miss = [];
  if (!config.workspace) miss.push("BITBUCKET_WORKSPACE");
  if (!config.repo) miss.push("BITBUCKET_REPO");
  if (!config.bbToken && !(config.bbUser && config.bbAppPassword)) {
    miss.push("BITBUCKET_TOKEN or (BITBUCKET_USER + BITBUCKET_APP_PASSWORD)");
  }
  if (!config.anthropicKey) miss.push("ANTHROPIC_API_KEY");
  if (miss.length) {
    throw new Error(
      "Missing config:\n  - " + miss.join("\n  - ") +
      "\n\nCopy .env.example to .env and fill it in."
    );
  }
}
