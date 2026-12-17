import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const marker = "<!-- stellar-docs-link-health -->";
const issueTitle = "📌 Docs link health findings";
const issueLabel = "link-health";
const site = "https://developers.stellar.org";

export function extractLinks(source) {
  // Ignore fenced example code. These often contain intentionally nonexistent URLs.
  const text = source.replace(/^\s*(```|~~~)[^\n]*\n[\s\S]*?^\s*\1[^\n]*$/gm, "");
  const links = [];
  for (const match of text.matchAll(/https?:\/\/[^\s<>"'`\[\]{}]+/g)) {
    const candidate = match[0].replace(/[),.;!?]+$/, "");
    try {
      const url = new URL(candidate);
      if (!url.hostname || url.username || url.password || url.hostname === "developers.stellar.org") continue;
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

// Match the same published content areas as the existing Mintlify link check.
function* publishedDocuments(base) {
  for (const directory of ["docs", "meetings", "snippets", "launch", ".mintlify/skills"]) {
    yield* documents(join(base, directory));
  }
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith(".mdx")) yield join(base, entry.name);
  }
}

export function loadRedirects(base = root) {
  const load = (path) => JSON.parse(readFileSync(join(base, path), "utf8"));
  const config = load("docs.json").redirects;
  const rules = Array.isArray(config) ? config : config?.$ref ? load(config.$ref) : [];
  if (!Array.isArray(rules)) throw new Error("Expected an array of Mintlify redirects");
  return rules;
}

const wildcard = ":slug*";
const routeKey = (path) => path.replace(/\/index\/?$/, "/").replace(/\/$/, "") || "/";
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function captureSlug(pattern, path) {
  const parts = pattern.split(wildcard);
  if (parts.length !== 2) return null;
  const [prefix, suffix] = parts;
  const match = path.match(new RegExp("^" + escapeRegex(prefix) + "(.+)" + escapeRegex(suffix) + "$"));
  if (match) return match[1];
  if (routeKey(path) === routeKey(pattern.replace("/" + wildcard, ""))) return "";
  return null;
}

// Git supplies the complete tracked page inventory; .mintignore uses gitignore syntax.
export function publishedRoutes(base) {
  const list = (...args) => execFileSync("git", ["ls-files", "-z", ...args], { cwd: base, encoding: "utf8" }).split("\0").filter(Boolean);
  const ignored = new Set(existsSync(join(base, ".mintignore"))
    ? list("--cached", "--ignored", "--exclude-from=.mintignore") : []);
  return new Set(list("--cached").filter((path) => {
    const [first] = path.split("/");
    return !ignored.has(path) && !first.startsWith(".") && first !== "snippets"
      && path !== "README.md" && /\.mdx?$/i.test(path);
  }).map((path) => routeKey("/" + path.replace(/\.mdx?$/i, ""))));
}

function redirectDestination(rules, path) {
  const exact = rules.find((rule) => !rule.source.includes(wildcard) && routeKey(rule.source) === path);
  if (exact) return exact.destination;
  for (const rule of rules) {
    const slug = captureSlug(rule.source, path);
    if (slug !== null) return slug
      ? rule.destination.replace(wildcard, slug)
      : rule.destination.replace("/" + wildcard, "");
  }
  return null;
}

export function removedRouteFindings(before, after, rules) {
  const issues = [];
  for (const source of [...before].sort()) {
    if (after.has(source)) continue;
    let path = source;
    const visited = new Set();
    while (!visited.has(path)) {
      visited.add(path);
      const destination = redirectDestination(rules, path);
      if (!destination) break;
      if (!(destination.startsWith("/") && !destination.startsWith("//")) && !/^https?:\/\//i.test(destination)) break;
      const url = new URL(destination, site);
      if (url.origin !== site) {
        path = null; // External destinations are checked by the scheduled live checker.
        break;
      }
      path = routeKey(url.pathname);
      if (after.has(path)) {
        path = null;
        break;
      }
    }
    if (path !== null) {
      issues.push(`Removed documentation route ${source} has no redirect to a surviving page (stopped at ${path}).`);
    }
  }
  return issues;
}

export function redirectProbes(rules, routes) {
  const exact = new Set(rules.filter((rule) => !rule.source.includes(wildcard)).map((rule) => routeKey(rule.source)));
  return rules.map((rule, index) => {
    const { source, destination } = rule;
    if (!source.includes(wildcard)) return { source, destination, rule };
    const candidates = destination.includes(wildcard)
      ? routes.map((path) => captureSlug(destination.split("#")[0], path)).filter((slug) => slug !== null)
      : ["link-health-probe"];
    for (const slug of candidates) {
      const expand = (pattern) => slug ? pattern.replace(wildcard, slug) : pattern.replace("/" + wildcard, "");
      const concrete = expand(source) || "/";
      // Avoid probing a more specific mapping instead of this wildcard.
      if (exact.has(routeKey(concrete)) || rules.slice(0, index).some((earlier) =>
        earlier.source.includes(wildcard) && captureSlug(earlier.source, concrete) !== null)) continue;
      return { source: concrete, destination: expand(destination) || "/", rule };
    }
    return { source, destination, rule, unprobeable: true };
  });
}

export function gatherTargets(base = root) {
  const targets = new Map();
  const add = (url, label, kind = "external", extra = {}) => {
    const existing = targets.get(url) ?? { url, references: [], kind };
    if (!existing.references.includes(label)) existing.references.push(label);
    if (kind === "redirect") Object.assign(existing, extra, { kind });
    targets.set(url, existing);
  };
  const routes = [];
  for (const path of publishedDocuments(base)) {
    const label = relative(base, path);
    for (const url of extractLinks(readFileSync(path, "utf8"))) add(url, label);
    if (!label.startsWith("snippets/") && !label.startsWith(".mintlify/")) {
      routes.push(routeKey("/" + label.replace(/\.(md|mdx)$/, "")));
    }
  }
  // Navigation can expose routes which are generated rather than checked-in MDX.
  const navigation = JSON.parse(readFileSync(join(base, "docs.json"), "utf8")).navigation;
  const collectRoutes = (value) => {
    if (Array.isArray(value)) {
      for (const entry of value) if (entry && typeof entry === "object") collectRoutes(entry);
    } else if (value && typeof value === "object") {
      const addRoute = (entry) => {
        if (typeof entry === "string" && !/^https?:\/\//.test(entry)) routes.push(routeKey("/" + entry.replace(/^\//, "")));
      };
      addRoute(value.root);
      if (Array.isArray(value.pages)) value.pages.forEach(addRoute);
      for (const entry of Object.values(value)) if (entry && typeof entry === "object") collectRoutes(entry);
    }
  };
  collectRoutes(navigation);
  const rules = loadRedirects(base);
  for (const probe of redirectProbes(rules, [...new Set(routes)].sort())) {
    const { source, destination, rule, unprobeable } = probe;
    const label = `config redirect: ${rule.source} → ${rule.destination}`;
    add(new URL(source, site).href, label, "redirect", { destination, unprobeable });
  }
  return [...targets.values()].sort((a, b) => a.url.localeCompare(b.url));
}

export function offlineFindings(base = root) {
  const issues = [];
  const seen = new Set();
  for (const { source, destination } of loadRedirects(base)) {
    if (seen.has(source)) issues.push(`Duplicate redirect source: ${source}`);
    seen.add(source);
    if (!source.startsWith("/") || source.startsWith("//")) issues.push(`Invalid redirect source: ${source}`);
    if (!(destination.startsWith("/") || /^https?:\/\//.test(destination)) || destination.startsWith("//")) {
      issues.push(`Invalid redirect destination: ${source} → ${destination}`);
    }
    if (destination.includes(wildcard) && !source.includes(wildcard)) {
      issues.push(`Unbound wildcard in redirect: ${source} → ${destination}`);
    }
  }
  return issues;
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
  const actual = new URL(result.finalUrl);
  const expected = new URL(target.destination, site);
  return actual.origin === expected.origin && routeKey(actual.pathname) === routeKey(expected.pathname) && (!expected.search || actual.search === expected.search) ? result : {
    ...result,
    state: "dead",
    reason: `Expected redirect to ${expected.href}; arrived at ${actual.href}`,
  };
}

export async function runChecks(targets, fetchImpl = fetch, concurrency = 12) {
  const results = new Array(targets.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, async () => {
    while (next < targets.length) {
      const index = next++;
      const target = targets[index];
      results[index] = target.unprobeable
        ? { ...target, state: "inconclusive", reason: "No unshadowed concrete route found for wildcard" }
        : { ...target, ...checkRedirect(target, await checkUrl(target.url, fetchImpl)) };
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
    `Offline redirect configuration findings: ${offline.length}.`, "",
    "Repeated HTTP 404/410 responses and mismatched redirect destinations count as broken. Authorization failures, rate limits, and temporary server errors are inconclusive.", "",
  ];
  if (runUrl) lines.push(`GitHub Actions run: ${runUrl}`, "");
  if (offline.length) {
    lines.push("### Redirect configuration findings", "", ...offline.map((x) => `- ${clean(x)}`), "");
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
  if (process.argv.includes("--offline")) {
    console.log(offline.length ? offline.join("\n") : "Redirect configuration checks passed.");
    if (offline.length && process.argv.includes("--strict")) process.exitCode = 1;
    const baseIndex = process.argv.indexOf("--base");
    if (baseIndex !== -1) {
      const base = process.argv[baseIndex + 1];
      if (!base || base.startsWith("--")) throw new Error("--base requires a base checkout directory");
      const removed = removedRouteFindings(publishedRoutes(resolve(base)), publishedRoutes(root), loadRedirects());
      console.log(removed.length ? removed.join("\n") : "All removed documentation routes have redirects.");
      if (removed.length) process.exitCode = 1;
    }
    return;
  }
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
