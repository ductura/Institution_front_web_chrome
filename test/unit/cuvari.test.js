import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { expand, unlisted, workers } from "../../scripts/cuvari/lib.mjs";
import { CUVARI, NIJE_CUVAR } from "../../scripts/cuvari/popis.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));

test("every test that walks files is on the guard list", () => {
  assert.deepEqual(unlisted(root, [CUVARI, NIJE_CUVAR]), [], "add the test to scripts/cuvari/popis.mjs");
});

test("every entry of the guard list matches a file", () => {
  for (const pattern of [...CUVARI, ...NIJE_CUVAR]) assert.notEqual(expand(root, [pattern]).length, 0, pattern);
});

test("a new walking test that is not listed is reported", () => {
  const repo = mkdtempSync(join(tmpdir(), "cuvari-"));
  try {
    execFileSync("git", ["init", "-q"], { cwd: repo });
    mkdirSync(join(repo, "scripts/x"), { recursive: true });
    mkdirSync(join(repo, "test"));
    writeFileSync(join(repo, "scripts/x/lint.mjs"), 'readdirSync(".");');
    writeFileSync(join(repo, "test/direct.test.js"), 'readdirSync("..");');
    writeFileSync(join(repo, "test/helper.test.js"), 'import { a } from "../scripts/x/lint.mjs";');
    writeFileSync(join(repo, "test/plain.test.js"), "1;");
    assert.deepEqual(unlisted(repo, [[]]).sort(), ["test/direct.test.js", "test/helper.test.js"]);
    assert.deepEqual(unlisted(repo, [["test/{direct,helper}.test.js"]]), []);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("vitest gets two workers only outside CI on a machine short of memory", () => {
  const GiB = 2 ** 30;
  assert.deepEqual(workers({}, 16 * GiB), ["--maxWorkers=2"]);
  assert.deepEqual(workers({ CI: "true" }, 16 * GiB), []);
  assert.deepEqual(workers({}, 64 * GiB), []);
});
