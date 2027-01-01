#!/usr/bin/env node
// What `ui (unit)` runs on a draft pull request (.github#383). "related": the
// guard tests of popis.mjs, `vitest related` of the changed files, and the tests
// next to them or naming them. "full": every unit test, as outside a draft, when
// a change can reach tests in a way the import graph does not show. ci-ok is red
// on every draft, and a "related" run certifies nothing (scripts/ci/vec-zeleno.mjs
// needs the full legs by name).
//
// Usage: nacrt.mjs opseg  (job `changes`: prints scope=related|full; DRAFT=true)
//        nacrt.mjs        (job `ui`: runs the "related" set of HEAD^1..HEAD)
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { expand, relatedTasks, runAll, tasksFor, testFiles } from "./lib.mjs";
import { CUVARI } from "./popis.mjs";

/** Source files whose tests the import graph, their folder or their name find. */
const SOURCE = /^(?:(?:packages\/[^/]+|src|catalog|e2e)\/.+\.(?:tsx?|css|md)|test\/unit\/[^/]+\.test\.js|docs\/.+|[^/]+\.md)$/;
/** Shared setup, settings and texts: any test may read them. */
const SHARED_FOLDER = /(?:^|\/)(?:config|locales|test-support|test-fakes|test-utils|__mocks__|__fixtures__)\//;
const SHARED_NAME = /^vitest\.|\.config\.|setup|test-support|test-utils|fake/i;
const narrow = (file) => SOURCE.test(file) && !SHARED_FOLDER.test(file) && !SHARED_NAME.test(basename(file));

/**
 * Not run here: `integrity` runs it on every event from a full checkout. The
 * checkout of `ui` leaves docs/snimke out, which makes it a partial clone, and
 * `git ls-files --eol` then fetches about 5000 blobs one by one (half an hour).
 */
export const ELSEWHERE = ["test/unit/gitattributes.test.js"];
/** Has a test with a time limit, so it does not share the machine. */
const ALONE = "packages/lekta";

/** The runs of a draft: `together` side by side, then `alone` one at a time. */
export const plan = (root, files, sources) => {
  const tasks = tasksFor(files.filter((f) => !ELSEWHERE.includes(f)));
  return {
    together: tasks.filter((t) => t.dir !== ALONE),
    alone: [...tasks.filter((t) => t.dir === ALONE), ...(sources.length ? relatedTasks(root, sources) : [])],
  };
};

/** [{ status, file }] of the pull request's merge commit against its first parent; null when not one. */
export const changes = (root) => {
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  if (git("rev-list", "--parents", "-n", "1", "HEAD").trim().split(" ").length !== 3) return null;
  const parts = git("diff", "--no-renames", "--name-status", "-z", "HEAD^1", "HEAD").split("\0");
  const out = [];
  for (let i = 0; i + 1 < parts.length; i += 2) out.push({ status: parts[i], file: parts[i + 1] });
  return out;
};

/** Anything not clearly narrow is "full": a deleted file, an unknown kind, shared setup. */
export const scope = (list, draft) =>
  draft && list?.length && list.every(({ status, file }) => (status === "A" || status === "M") && narrow(file))
    ? "related"
    : "full";

/** Tests the graph may miss: in the folder of a changed file, or naming it in their text. */
export const neighbours = (root, changed) => {
  const folders = new Set(changed.map((f) => dirname(f)));
  const names = changed.map((f) => basename(f));
  return testFiles(root).filter((test) => {
    if (test.startsWith("e2e/")) return false;
    if (folders.has(dirname(test))) return true;
    const code = readFileSync(join(root, test), "utf8");
    return names.some((name) => code.includes(name));
  });
};

async function main(argv, env) {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  if (argv[0] === "opseg") {
    let value = "full";
    try {
      value = scope(changes(root), env.DRAFT === "true");
    } catch (error) {
      console.error(`nacrt: every unit test runs (${error.message.split("\n")[0]})`);
    }
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `scope=${value}\n`);
    console.log(`scope=${value}`);
    return 0;
  }
  const list = changes(root);
  if (scope(list, true) !== "related") throw new Error("nacrt: this change needs every unit test, not the related ones");
  const changed = list.map((c) => c.file);
  const guards = expand(root, CUVARI);
  const near = neighbours(root, changed).filter((f) => !guards.includes(f));
  const sources = changed.filter((f) => /\.(?:tsx?|css)$/.test(f));
  const { together, alone } = plan(root, [...guards, ...near], sources);
  return (await runAll(root, together, "nacrt", alone)) ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(await main(process.argv.slice(2), process.env));
}
