import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export function checkPointers({ pointers, redirects, readSource, hasPage }) {
  const issues = [];
  for (const { source, destination } of pointers.redirects) {
    const matches = redirects.filter((rule) => rule.source === source);
    if (matches.length !== 1 || matches[0].destination !== destination) {
      issues.push(`${source}: expected exactly one explicit redirect to ${destination}`);
    }
    if (!hasPage(destination)) {
      issues.push(`${source}: expected destination page ${destination} is missing`);
    }
  }

  for (const { file, url } of pointers.links) {
    const expected = new URL(url);
    const text = readSource(file);
    const urls = text?.match(/https:\/\/[^\s<>"'`)\]]+/g) ?? [];
    const found = urls.some((raw) => {
      try {
        const candidate = new URL(raw);
        if (candidate.origin !== expected.origin || candidate.username || candidate.password) return false;
        return candidate.pathname === expected.pathname ||
          (expected.hostname === "github.com" && candidate.pathname.startsWith(`${expected.pathname}/`));
      } catch {
        return false;
      }
    });
    if (!found) issues.push(`${file}: expected canonical pointer ${url}`);
  }
  return issues;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const root = new URL("../", import.meta.url);
  const load = (path) => JSON.parse(readFileSync(new URL(path, root), "utf8"));
  const redirectsConfig = load("docs.json").redirects;
  const redirects = Array.isArray(redirectsConfig) ? redirectsConfig : load(redirectsConfig.$ref);
  const pointers = load("config/critical-docs-pointers.json");
  const issues = checkPointers({
    pointers,
    redirects,
    readSource: (file) => {
      const path = fileURLToPath(new URL(file, root));
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    },
    hasPage: (route) => [".mdx", ".md", "/index.mdx", "/index.md"].some(
      (suffix) => existsSync(new URL(`.${route.split("#")[0]}${suffix}`, root))
    ),
  });
  for (const issue of issues) console.log(`- ${issue}`);
  if (!issues.length) console.log("Critical redirect and canonical pointer checks passed.");
  // Advisory by default: these findings are not a build gate.
  if (issues.length && process.argv.includes("--strict")) process.exitCode = 1;
}
