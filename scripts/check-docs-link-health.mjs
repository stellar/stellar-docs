import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkPointers } from "./check-critical-pointers.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const marker = "<!-- stellar-docs-link-health -->";
const issueTitle = "📌 Docs link health findings";
const issueLabel = "link-health";
const site = "https://developers.stellar.org";

export function extractLinks(source) {
  // Ignore fenced example code. These often contain intentionally nonexistent URLs.
  const text = source.replace(/^\s*(```|~~~)[^\n]*\n[\s\S]*?^\s*\1[^\n]*$/gm, "");
  const links = [];
  for (const match of text.matchAll(/https:\/\/[^\s<>"'`\[\]{}]+/g)) {
    const candidate = match[0].replace(/[),.;!?]+$/, "");
    try {
      const url = new URL(candidate);
      if (url.protocol !== "https:" || !url.hostname || url.hostname === "developers.stellar.org") continue;
      // Strip fragments: they are not part of an HTTP request.
      url.hash = "";
      links.push(url.href);
    } catch { /* Not a URL. */ }
  }
  return [...new Set(links)];
}

function* documents(directory) {
  if (!existsSync(directory)) return;
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* documents(path);
    else if (entry.isFile() && /\.(md|mdx)$/i.test(entry.name)) yield path;
  }
}

export function gatherTargets(base = root) {
  const targets = new Map();
  const add = (url, label, kind = "external") => {
    const existing = targets.get(url) ?? { url, references: [], kind };
    existing.references.push(label);
    if (kind !== "external") existing.kind = kind;
    targets.set(url, existing);
  };
  for (const path of documents(join(base, "docs"))) {
    const label = path.slice(base.length + (base.endsWith("/") ? 0 : 1));
    for (const url of extractLinks(readFileSync(path, "utf8"))) add(url, label);
  }
  const pointers = JSON.parse(readFileSync(join(base, "config/critical-docs-pointers.json"), "utf8"));
  for (const { url, file } of pointers.links) add(url, `canonical: ${file}`, "critical");
  for (const { source, destination } of pointers.redirects) {
    add(new URL(source, site).href, `redirect: ${source} → ${destination}`, "redirect");
  }
  return [...targets.values()].sort((a, b) => a.url.localeCompare(b.url));
}

export function offlineFindings(base = root) {
  const load = (path) => JSON.parse(readFileSync(join(base, path), "utf8"));
  const redirectConfig = load("docs.json").redirects;
  const redirects = Array.isArray(redirectConfig) ? redirectConfig : load(redirectConfig.$ref);
  return checkPointers({
    pointers: load("config/critical-docs-pointers.json"),
    redirects,
    readSource: (path) => existsSync(join(base, path)) ? readFileSync(join(base, path), "utf8") : null,
    hasPage: (route) => [".mdx", ".md", "/index.mdx", "/index.md"].some(
      (ext) => existsSync(join(base, `${route.replace(/^\//, "")}${ext}`))
    ),
  });
}

async function request(url, fetchImpl, timeoutMs) {
  const response = await fetchImpl(url, {
    method: "GET",
    redirect: "follow",
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "user-agent": "stellar-docs-link-health/1.0", accept: "*/*" },
  });
  if (response.body) await response.body.cancel().catch(() => {});
  return { status: response.status, finalUrl: response.url || url };
}

export async function checkUrl(url, fetchImpl = fetch, timeoutMs = 10000) {
  let previousDead = false;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const result = await request(url, fetchImpl, timeoutMs);
      if (result.status >= 200 && result.status < 400) return { state: "ok", ...result };
      if (result.status === 401 || result.status === 403 || result.status === 429) return { state: "inconclusive", ...result };
      if (result.status === 404 || result.status === 410) {
        if (previousDead) return { state: "dead", ...result };
        previousDead = true;
        continue;
      }
      if (result.status < 500) return { state: "inconclusive", ...result };
      if (attempt === 1) return { state: "inconclusive", ...result };
    } catch (error) {
      if (attempt === 1) return { state: "inconclusive", reason: error.message };
    }
  }
  return { state: "inconclusive", reason: "No definitive response" };
}

export function checkRedirect(target, result) {
  if (target.kind !== "redirect" || result.state !== "ok") return result;
  const destination = target.references[0]?.split(" → ")[1];
  if (!destination) return result;
  const actual = new URL(result.finalUrl).pathname.replace(/\/$/, "");
  const expected = destination.replace(/\/$/, "");
  return actual === expected ? result : {
    ...result,
    state: "dead",
    reason: `Expected redirect to ${destination}; arrived at ${actual}`,
  };
}

export async function runChecks(targets, fetchImpl = fetch, concurrency = 12) {
  const results = new Array(targets.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, async () => {
    while (next < targets.length) {
      const index = next++;
      const target = targets[index];
      results[index] = { ...target, ...checkRedirect(target, await checkUrl(target.url, fetchImpl)) };
    }
  }));
  return results;
}

const clean = (value) => String(value).replace(/\|/g, "\\|").replace(/[\r\n]/g, " ").replace(/`/g, "'");
export function renderReport(results, offline = [], runUrl = "") {
  const dead = results.filter((x) => x.state === "dead");
  const unknown = results.filter((x) => x.state === "inconclusive");
  const lines = [marker, "## Documentation link health", "",
    `Checked ${results.length} unique URLs: ${results.length - dead.length - unknown.length} reachable, ${dead.length} confirmed broken, ${unknown.length} inconclusive.`,
    `Offline pointer findings: ${offline.length}.`, "",
    "Only repeated HTTP 404/410 responses count as broken. Authorization failures, rate limits, and temporary server errors are inconclusive.", "",
  ];
  if (runUrl) lines.push(`GitHub Actions run: ${runUrl}`, "");
  if (offline.length) {
    lines.push("### Configuration and pointer findings", "", ...offline.map((x) => `- ${clean(x)}`), "");
  }
  for (const [heading, entries] of [["Confirmed broken links", dead], ["Inconclusive links", unknown]]) {
    if (!entries.length) continue;
    lines.push(`### ${heading}`, "", "| HTTP / reason | Destination | Referenced in |", "| --- | --- | --- |");
    for (const entry of entries.slice(0, 100)) {
      lines.push(`| ${clean(entry.reason ?? entry.status ?? "unknown")} | ${clean(entry.url)} | ${clean(entry.references.slice(0, 4).join(", "))} |`);
    }
    if (entries.length > 100) lines.push(`\n${entries.length - 100} additional findings omitted; see the Actions logs.\n`);
    lines.push("");
  }
  return { text: lines.join("\n"), actionable: dead.length + offline.length, dead: dead.length, inconclusive: unknown.length };
}

export async function syncIssue(report, { fetchImpl = fetch, repository, token, runUrl } = {}) {
  if (!repository || !token) return "skipped: no GitHub repository or token";
  const [owner, name] = repository.split("/");
  if (!owner || !name) throw new Error("Invalid GITHUB_REPOSITORY");
  const api = `https://api.github.com/repos/${owner}/${name}/issues`;
  const headers = {
    authorization: `Bearer ${token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "content-type": "application/json",
  };
  const call = async (url, options = {}) => {
    const response = await fetchImpl(url, { ...options, headers });
    if (!response.ok) throw new Error(`GitHub API ${response.status} for ${url}`);
    return response.status === 204 ? null : response.json();
  };
  const labelsApi = `https://api.github.com/repos/${owner}/${name}/labels`;
  const ensureLabel = async () => {
    const url = `${labelsApi}/${issueLabel}`;
    const response = await fetchImpl(url, { headers });
    if (response.ok) return;
    if (response.status !== 404) throw new Error(`GitHub API ${response.status} for ${url}`);
    const created = await fetchImpl(labelsApi, {
      method: "POST", headers,
      body: JSON.stringify({ name: issueLabel, color: "1d76db", description: "Automated documentation link health findings" }),
    });
    if (created.ok) return;
    // Another run may have created the label concurrently.
    if (created.status === 422 && (await fetchImpl(url, { headers })).ok) return;
    throw new Error(`GitHub API ${created.status} for ${labelsApi}`);
  };
  let prior;
  for (let page = 1; page <= 10 && !prior; page++) {
    const batch = await call(`${api}?state=all&per_page=100&page=${page}`);
    prior = batch.find((item) => !item.pull_request && item.body?.includes(marker));
    if (batch.length < 100) break;
  }
  const body = report.text + (runUrl ? `\n\n[Latest run](${runUrl})\n` : "");
  if (report.actionable || prior) await ensureLabel();
  if (prior && !prior.labels?.some((label) => label.name === issueLabel)) {
    // Add rather than replace labels assigned by maintainers.
    await call(`${api}/${prior.number}/labels`, { method: "POST", body: JSON.stringify({ labels: [issueLabel] }) });
  }
  if (report.actionable) {
    if (prior) {
      if (prior.body !== body || prior.state !== "open") {
        await call(`${api}/${prior.number}`, { method: "PATCH", body: JSON.stringify({ body, state: "open" }) });
      }
      return `updated issue #${prior.number}`;
    }
    const created = await call(api, { method: "POST", body: JSON.stringify({ title: issueTitle, body, labels: [issueLabel] }) });
    return `created issue #${created.number}`;
  }
  if (prior?.state === "open") {
    await call(`${api}/${prior.number}`, { method: "PATCH", body: JSON.stringify({ state: "closed", state_reason: "completed", body }) });
    return `closed resolved issue #${prior.number}`;
  }
  return "no actionable findings";
}

async function main() {
  const offline = offlineFindings();
  const targets = gatherTargets();
  const results = await runChecks(targets);
  const runUrl = process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID
    ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : "";
  const report = renderReport(results, offline, runUrl);
  console.log(report.text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.text + "\n");
  const status = await syncIssue(report, {
    repository: process.env.GITHUB_REPOSITORY,
    token: process.env.GITHUB_TOKEN,
    runUrl,
  });
  console.log(status);
  // Findings are advisory: do not fail the workflow or a documentation build.
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error); process.exitCode = 1; });
}
