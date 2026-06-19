// Anthropic Messages API client (zero deps) + the two reasoning steps:
//   analyzeFile()  — propose candidate findings for one changed file
//   verifyFinding() — one skeptic pass that tries to REFUTE a candidate
// Structured output is requested as JSON and defensively extracted.

import { config } from "./config.mjs";
import { WHAT_TO_FLAG, NEVER_FLAG } from "./rules.mjs";

const ENDPOINT = "https://api.anthropic.com/v1/messages";

async function call(model, system, user, { maxTokens = 4000, temperature = 0 } = {}) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "x-api-key": config.anthropicKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      temperature,
      system,
      messages: [{ role: "user", content: user }],
    }),
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error(`Anthropic ${res.status} ${res.statusText}: ${t.slice(0, 400)}`);
  }
  const data = await res.json();
  return (data.content || []).map((b) => b.text || "").join("").trim();
}

// Pull the first JSON value (array or object) out of a model reply.
function extractJson(text) {
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.search(/[[{]/);
  if (start === -1) return null;
  const open = body[start];
  const close = open === "[" ? "]" : "}";
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < body.length; i++) {
    const c = body[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(body.slice(start, i + 1)); } catch { return null; }
      }
    }
  }
  return null;
}

const ANALYZE_SYSTEM = `You are a senior frontend engineer reviewing a pull request. You are precise,
skeptical, and quiet. Your reputation rests on every comment being a real,
actionable problem a senior dev would change. You ground suggestions in how THIS
repo already writes code (you are shown the full file and sibling files).

${WHAT_TO_FLAG}

${NEVER_FLAG}

Return ONLY a JSON array (possibly empty). Each item:
{
  "line": <number, a NEW line from the diff this is about>,
  "severity": "high" | "medium" | "low",
  "category": "correctness" | "pattern" | "security" | "maintainability",
  "title": "<short, specific>",
  "explanation": "<why it is a real problem, citing the concrete evidence>",
  "suggestion": "<the concrete change, in this repo's style>",
  "confidence": <0.0-1.0, your honest probability this is real and worth a comment>
}
If nothing meets the bar, return []. Do not invent issues to seem useful.`;

export async function analyzeFile({ path, rendered, fileText, siblings }) {
  const ctx = [];
  ctx.push(`FILE UNDER REVIEW: ${path}`);
  ctx.push(`\nDIFF (lines marked NEW are the only lines this PR introduces; cite a NEW line number):\n${rendered}`);
  if (fileText) ctx.push(`\nFULL FILE (for context — review only the NEW lines):\n${fileText}`);
  if (siblings && siblings.length) {
    ctx.push(`\nSIBLING FILES (the repo's established patterns for this area — match them):`);
    for (const s of siblings) ctx.push(`\n--- ${s.name} ---\n${s.text}`);
  }
  ctx.push(`\nReview the NEW lines. Return the JSON array per the system instructions.`);

  const reply = await call(config.model, ANALYZE_SYSTEM, ctx.join("\n"), { maxTokens: 4000 });
  const arr = extractJson(reply);
  if (!Array.isArray(arr)) return [];
  return arr
    .filter((f) => f && Number.isFinite(f.line) && f.title && f.explanation)
    .map((f) => ({
      path,
      line: f.line,
      severity: ["high", "medium", "low"].includes(f.severity) ? f.severity : "medium",
      category: f.category || "correctness",
      title: String(f.title).slice(0, 200),
      explanation: String(f.explanation),
      suggestion: f.suggestion ? String(f.suggestion) : "",
      confidence: Number.isFinite(f.confidence) ? f.confidence : 0.5,
    }));
}

const VERIFY_SYSTEM = `You are an adversarial reviewer of PROPOSED review comments. Your job is to
REFUTE the proposed comment. Most proposed comments should be rejected: style
opinions, things the linter/types already handle, speculative edge cases, and
"technically true but not worth a comment" all get REJECTED. You confirm ONLY
when you are convinced the comment describes a REAL, concrete bug, security
issue, or clear violation of THIS repo's established pattern that a senior dev
would actually change.

Default to reject when uncertain. Return ONLY JSON:
{ "verdict": "confirm" | "reject", "reason": "<one sentence>" }`;

export async function verifyFinding(finding, { path, rendered, fileText }) {
  const user = [
    `PROPOSED COMMENT on ${path} line ${finding.line}:`,
    `  title: ${finding.title}`,
    `  category: ${finding.category} | claimed severity: ${finding.severity}`,
    `  explanation: ${finding.explanation}`,
    `  suggestion: ${finding.suggestion}`,
    ``,
    `THE DIFF (NEW = introduced lines):`,
    rendered,
    fileText ? `\nFULL FILE:\n${fileText}` : ``,
    ``,
    `Try to refute this comment. Is it really worth posting? Return the JSON verdict.`,
  ].join("\n");

  const reply = await call(config.verifyModel, VERIFY_SYSTEM, user, { maxTokens: 500 });
  const v = extractJson(reply);
  const verdict = v && v.verdict === "confirm" ? "confirm" : "reject";
  return { verdict, reason: (v && v.reason) || "no reason given" };
}
