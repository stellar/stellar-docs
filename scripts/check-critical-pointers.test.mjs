import { test } from "node:test";
import assert from "node:assert/strict";
import { checkPointers } from "./check-critical-pointers.mjs";

const source = "/old/docs";
const destination = "/docs/current";
const file = "docs/current.mdx";
const url = "https://github.com/stellar/stellar-cli";
const pointers = { redirects: [{ source, destination }], links: [{ file, url }] };
const redirects = [{ source, destination }];

test("allows links within the canonical repo, but not lookalike repos or hosts", () => {
  const check = (text) => checkPointers({
    pointers, redirects, hasPage: () => true, readSource: () => text,
  });
  assert.deepEqual(check(`[CLI](${url}/releases/latest)`), []);
  assert.equal(check(`[CLI](${url}-archived)`).length, 1);
  assert.equal(check("[CLI](https://github.com.example/stellar/stellar-cli)").length, 1);
});

test("reports a lost, duplicate, or retargeted rule and a missing destination", () => {
  for (const rules of [[], [...redirects, ...redirects], [{ source, destination: "/elsewhere" }]]) {
    assert.equal(checkPointers({
      pointers, redirects: rules, hasPage: () => false, readSource: () => null,
    }).length, 3);
  }
});
