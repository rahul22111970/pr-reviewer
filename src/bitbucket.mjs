// Minimal Bitbucket Cloud REST v2.0 client (zero deps, global fetch).
// Docs: https://developer.atlassian.com/cloud/bitbucket/rest/

import { config } from "./config.mjs";

const API = "https://api.bitbucket.org/2.0";

function authHeader() {
  if (config.bbToken) return "Bearer " + config.bbToken;
  const basic = Buffer.from(`${config.bbUser}:${config.bbAppPassword}`).toString("base64");
  return "Basic " + basic;
}

function repoBase() {
  return `${API}/repositories/${config.workspace}/${config.repo}`;
}

async function req(url, { method = "GET", body, raw = false } = {}) {
  const headers = { Authorization: authHeader() };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Bitbucket ${method} ${url} -> ${res.status} ${res.statusText}\n${text.slice(0, 500)}`);
  }
  return raw ? res.text() : res.json();
}

export async function getPullRequest(id) {
  return req(`${repoBase()}/pullrequests/${id}`);
}

// Raw unified diff for the PR (text/plain). fetch follows the redirect Bitbucket issues.
export async function getDiff(id) {
  return req(`${repoBase()}/pullrequests/${id}/diff`, { raw: true });
}

// Post a general (PR-level) comment.
export async function postSummaryComment(id, text) {
  return req(`${repoBase()}/pullrequests/${id}/comments`, {
    method: "POST",
    body: { content: { raw: text } },
  });
}

// Post an inline comment anchored to a new-file line.
// `line` is the line number in the destination (post-merge) file.
export async function postInlineComment(id, { path, line, text }) {
  return req(`${repoBase()}/pullrequests/${id}/comments`, {
    method: "POST",
    body: { content: { raw: text }, inline: { path, to: line } },
  });
}
