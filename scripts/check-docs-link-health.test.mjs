import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRedirect, checkUrl, extractLinks, renderReport, syncIssue } from "./check-docs-link-health.mjs";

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

test("checks the actual landing path of critical redirects", () => {
  const target = { kind: "redirect", references: ["redirect: /old → /docs/new"] };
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
