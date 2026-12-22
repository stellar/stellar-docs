import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkRedirect, checkUrl, extractLinks, gatherTargets, offlineFindings, publishedRoutes, removedRouteFindings, redirectProbes, renderReport, runChecks, syncIssue } from "./check-docs-link-health.mjs";

function fetchStatuses(statuses) {
  const methods = [];
  return {
    methods,
    fetchImpl: async (url, options) => {
      methods.push(options.method);
      return { status: statuses.shift(), url, body: null };
    },
  };
}

test("extracts and deduplicates external HTTPS URLs, ignoring fenced code", () => {
  assert.deepEqual(extractLinks("[a](https://github.com/stellar/stellar-cli)\n[a](https://github.com/stellar/stellar-cli)\n```ts\nhttps://example.com/fake\n```\nhttps://developers.stellar.org/docs"), ["https://github.com/stellar/stellar-cli"]);
});

test("confirms two 404/410 statuses before reporting a dead link", async () => {
  const mock = fetchStatuses([404, 410]);
  assert.equal((await checkUrl("https://example.org/missing", mock.fetchImpl)).state, "dead");
  assert.deepEqual(mock.methods, ["GET", "GET"]);
});

test("does not report transient 404 as broken", async () => {
  const mock = fetchStatuses([404, 200]);
  assert.equal((await checkUrl("https://example.org/ok", mock.fetchImpl)).state, "ok");
});

test("treats blocked, rate-limited, and temporary errors as inconclusive", async () => {
  for (const statuses of [[401], [403], [429], [503, 503], [503, 404]]) {
    const mock = fetchStatuses([...statuses]);
    assert.equal((await checkUrl("https://example.org", mock.fetchImpl)).state, "inconclusive");
  }
});

test("checks the actual landing path of configured redirects", () => {
  const target = { kind: "redirect", destination: "/docs/new" };
  assert.equal(checkRedirect(target, { state: "ok", finalUrl: "https://developers.stellar.org/docs/new" }).state, "ok");
  assert.equal(checkRedirect(target, { state: "ok", finalUrl: "https://developers.stellar.org/elsewhere" }).state, "dead");
});

test("renders a single advisory report with actionable and inconclusive counts", () => {
  const report = renderReport([
    { state: "dead", status: 404, url: "https://example.org/404", references: ["docs/a.mdx"] },
    { state: "inconclusive", status: 429, url: "https://example.org/429", references: ["docs/b.mdx"] },
  ], ["lost redirect"]);
  assert.equal(report.actionable, 2);
  assert.equal(report.inconclusive, 1);
  assert.match(report.text, /docs\/a.mdx/);
});

test("creates one issue, reuses it, and closes when healthy", async () => {
  let issue;
  let labelExists = false;
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push(`${opts.method ?? "GET"} ${url}`);
    if (url.endsWith("/labels/link-health")) {
      return { ok: labelExists, status: labelExists ? 200 : 404 };
    }
    if (url.endsWith("/stellar-docs/labels")) {
      assert.equal(JSON.parse(opts.body).name, "link-health");
      labelExists = true;
      return { ok: true, status: 201 };
    }
    if (!opts.method) return { ok: true, status: 200, json: async () => issue ? [issue] : [] };
    const payload = JSON.parse(opts.body);
    if (opts.method === "POST" && url.endsWith("/42/labels")) {
      issue.labels.push(...payload.labels.map((name) => ({ name })));
    } else if (opts.method === "POST") {
      issue = { number: 42, state: "open", body: payload.body, labels: payload.labels.map((name) => ({ name })) };
    }
    if (opts.method === "PATCH") issue = { ...issue, ...payload };
    return { ok: true, status: 200, json: async () => issue };
  };
  const options = { fetchImpl, repository: "stellar/stellar-docs", token: "test-token" };
  const bad = renderReport([{ state: "dead", status: 404, url: "https://example.org", references: ["docs/page.mdx"] }]);
  assert.match(await syncIssue(bad, options), /created issue #42/);
  assert.deepEqual(issue.labels, [{ name: "link-health" }]);
  // Simulate a preexisting report with only a maintainer-assigned label.
  issue.labels = [{ name: "documentation" }];
  assert.match(await syncIssue(bad, options), /updated issue #42|issue #42/);
  assert.deepEqual(issue.labels, [{ name: "documentation" }, { name: "link-health" }]);
  assert.match(await syncIssue(renderReport([]), options), /closed resolved issue #42/);
  assert.equal(calls.filter((value) => value.endsWith("/issues") && value.startsWith("POST ")).length, 1);
  assert.equal(calls.filter((value) => value === "POST https://api.github.com/repos/stellar/stellar-docs/labels").length, 1);
  assert.equal(calls.filter((value) => value.endsWith("/42/labels") && value.startsWith("POST ")).length, 1);
});

test("discovers newly added docs and redirects without a curated list", async () => {
  const base = mkdtempSync(join(tmpdir(), "stellar-link-health-"));
  try {
    mkdirSync(join(base, "docs"), { recursive: true });
    mkdirSync(join(base, "config"), { recursive: true });
    mkdirSync(join(base, "snippets"), { recursive: true });
    const rules = [
      { source: "/old", destination: "/docs/new#heading" },
      { source: "/legacy/:slug*", destination: "/docs/:slug*" },
      { source: "/external", destination: "https://example.org/external" },
      { source: "/unknown/:slug*", destination: "/not-published/:slug*" },
    ];
    writeFileSync(join(base, "docs.json"), JSON.stringify({ redirects: { $ref: "config/redirects.json" } }));
    writeFileSync(join(base, "config/redirects.json"), JSON.stringify(rules));
    writeFileSync(join(base, "docs/new.mdx"), "[repo](https://github.com/stellar/new-repo) and [chat](https://discord.gg/new)");
    writeFileSync(join(base, "snippets/new.mdx"), "[other](http://example.org/new)");
    const targets = gatherTargets(base);
    for (const url of ["https://github.com/stellar/new-repo", "https://discord.gg/new", "http://example.org/new", "https://developers.stellar.org/old", "https://developers.stellar.org/legacy/new", "https://developers.stellar.org/external"]) {
      assert.ok(targets.some((target) => target.url === url), url);
    }
    const unprobeable = targets.find((target) => target.unprobeable);
    assert.ok(unprobeable);
    const results = await runChecks([unprobeable], () => { throw new Error("must not request literal wildcard"); });
    assert.equal(results[0].state, "inconclusive");
    assert.deepEqual(offlineFindings(base), []);
    writeFileSync(join(base, "docs/future.mdx"), "[future](https://example.org/future)");
    assert.ok(gatherTargets(base).some((target) => target.url === "https://example.org/future"));
    writeFileSync(join(base, "config/redirects.json"), JSON.stringify([...rules, rules[0]]));
    assert.match(offlineFindings(base)[0], /Duplicate redirect source/);
    writeFileSync(join(base, "docs.json"), JSON.stringify({ redirects: rules }));
    assert.deepEqual(offlineFindings(base), []);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test("wildcard probes avoid exact and earlier wildcard rules", () => {
  const rules = [
    { source: "/legacy/one", destination: "/docs/one" },
    { source: "/legacy/sub/:slug*", destination: "/docs/sub/:slug*" },
    { source: "/legacy/:slug*", destination: "/docs/:slug*" },
  ];
  const probes = redirectProbes(rules, ["/docs/one", "/docs/sub/two", "/docs/three"]);
  assert.equal(probes[2].source, "/legacy/three");
});

test("redirect comparisons use the destination origin and ignore fragments", () => {
  const target = { kind: "redirect", destination: "https://example.org/path#heading" };
  assert.equal(checkRedirect(target, { state: "ok", finalUrl: "https://example.org/path/" }).state, "ok");
  assert.equal(checkRedirect(target, { state: "ok", finalUrl: "https://wrong.example/path" }).state, "dead");
});

test("wildcard redirects can use a real zero-segment destination", () => {
  const [probe] = redirectProbes([{ source: "/old/:slug*", destination: "/docs/new/:slug*" }], ["/docs/new"]);
  assert.equal(probe.source, "/old");
  assert.equal(probe.destination, "/docs/new");
});

test("requires redirects for deleted, moved, renamed, or unpublished routes", () => {
  const before = new Set(["/docs/deleted", "/docs/old", "/docs/hidden", "/docs/unchanged"]);
  const after = new Set(["/docs/new", "/docs/unchanged"]);
  assert.deepEqual(removedRouteFindings(before, after, []).map((finding) => finding.split(" ")[3]), [
    "/docs/deleted", "/docs/hidden", "/docs/old",
  ]);
  const rules = [
    { source: "/docs/deleted", destination: "/docs/new#replacement" },
    { source: "/docs/hidden", destination: "https://stellar.org/learn" },
    { source: "/docs/old", destination: "/docs/new" },
  ];
  assert.deepEqual(removedRouteFindings(before, after, rules), []);
});

test("removed routes accept wildcard and chained redirects but reject missing targets and loops", () => {
  const before = new Set(["/old/a", "/old", "/loop", "/missing", "/shadow/a", "/same-site"]);
  const after = new Set(["/new/a", "/new"]);
  const rules = [
    { source: "/old/:slug*", destination: "/intermediate/:slug*" },
    { source: "/intermediate/:slug*", destination: "/new/:slug*" },
    { source: "/loop", destination: "/loop" },
    { source: "/missing", destination: "/not-published" },
    { source: "/shadow/:slug*", destination: "/new/:slug*" },
    { source: "/shadow/a", destination: "/not-published" },
    { source: "/same-site", destination: "https://developers.stellar.org/not-published" },
  ];
  assert.deepEqual(removedRouteFindings(before, after, rules).map((finding) => finding.split(" ")[3]), [
    "/loop", "/missing", "/same-site", "/shadow/a",
  ]);
});

test("inventories tracked published routes in base and head, excluding drafts and snippets", () => {
  const base = mkdtempSync(join(tmpdir(), "stellar-link-base-"));
  const head = mkdtempSync(join(tmpdir(), "stellar-link-head-"));
  try {
    for (const checkout of [base, head]) {
      execFileSync("git", ["init", "-q", checkout]);
      const put = (path, content = "") => {
        mkdirSync(join(checkout, path, ".."), { recursive: true });
        writeFileSync(join(checkout, path), content);
      };
      put(".mintignore", "/docs/draft.mdx\n/docs/**/CONTRIBUTING.md\n" + (checkout === head ? "/docs/hidden.mdx\n" : ""));
      put("docs/draft.mdx");
      put("docs/nested/CONTRIBUTING.md");
      put("docs/hidden.mdx");
      put("snippets/fragment.mdx");
      put(".mintlify/skills/raw.md");
      put("index.mdx");
      put(checkout === base ? "docs/same.mdx" : "docs/same/index.mdx");
      put(checkout === base ? "docs/old.mdx" : "new-section/new.mdx");
      execFileSync("git", ["add", "."], { cwd: checkout });
      put("docs/untracked.mdx");
    }
    const before = publishedRoutes(base);
    const after = publishedRoutes(head);
    assert.deepEqual([...before].sort(), ["/", "/docs/hidden", "/docs/old", "/docs/same"]);
    assert.deepEqual([...after].sort(), ["/", "/docs/same", "/new-section/new"]);
    assert.equal(removedRouteFindings(before, after, []).length, 2);
    assert.deepEqual(removedRouteFindings(before, after, [
      { source: "/docs/hidden", destination: "/docs/same" },
      { source: "/docs/old", destination: "/new-section/new" },
    ]), []);
  } finally {
    rmSync(base, { recursive: true, force: true });
    rmSync(head, { recursive: true, force: true });
  }
});
