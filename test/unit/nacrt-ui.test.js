import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseDocument } from "yaml";

import { changes, ELSEWHERE, neighbours, plan, scope } from "../../scripts/cuvari/nacrt.mjs";
import { groupGreen } from "../../scripts/ci/vec-zeleno.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const { jobs } = parseDocument(readFileSync(join(root, ".github/workflows/ci.yml"), "utf8")).toJS();
const of = (...files) => files.map((file) => ({ status: "M", file }));

test("a draft is narrowed only for source and documents", () => {
  const narrow = of("packages/app/src/host/x/View.tsx", "src/client/api.ts", "packages/ui/src/a.module.css", "docs/x.md", "README.md");
  assert.equal(scope(narrow, true), "related");
  assert.equal(scope(narrow, false), "full", "outside a draft every test runs");
  assert.equal(scope([], true), "full");
  assert.equal(scope(null, true), "full");
});

test("shared setup, settings, texts, unknown kinds and deletions run every test", () => {
  for (const file of [
    "package.json", "packages/app/package.json", "pnpm-lock.yaml", "packages/app/tsconfig.json",
    "locales/hr.json", "packages/app/src/config/flags.ts", "packages/app/test-support/render.tsx",
    "src/components/vitest.alias.ts", "packages/app/vitest.config.ts", "packages/app/next.config.ts",
    "packages/app/src/test-utils.ts", "packages/app/src/setup.ts", "packages/app/test-fakes/a.ts",
    "scripts/forbidden-terms/scan.ts", ".github/workflows/ci.yml", "src/client/contract.generated.json",
  ]) {
    assert.equal(scope(of("src/client/api.ts", file), true), "full", file);
  }
  assert.equal(scope([{ status: "D", file: "src/client/api.ts" }], true), "full");
});

test("the changes are the merge commit against its first parent, else unknown", () => {
  const repo = mkdtempSync(join(tmpdir(), "nacrt-"));
  try {
    const git = (...args) => execFileSync("git", ["-c", "user.name=a", "-c", "user.email=a@example.invalid", ...args], { cwd: repo });
    const write = (file, text) => {
      mkdirSync(dirname(join(repo, file)), { recursive: true });
      writeFileSync(join(repo, file), text);
      git("add", file);
    };
    git("init", "-q", "-b", "main");
    write("src/a/a.ts", "1");
    write("src/a/a.test.ts", "1");
    write("src/b/reads.test.ts", 'readFileSync("../a/a.ts")');
    write("src/c/other.test.ts", "1");
    git("commit", "-qm", "base");
    assert.equal(changes(repo), null, "not a merge commit");
    git("checkout", "-qb", "topic");
    write("src/a/a.ts", "2");
    git("commit", "-qm", "change");
    git("checkout", "-q", "main");
    git("merge", "-q", "--no-ff", "--no-edit", "topic");
    assert.deepEqual(changes(repo), [{ status: "M", file: "src/a/a.ts" }]);
    assert.deepEqual(neighbours(repo, ["src/a/a.ts"]).sort(), ["src/a/a.test.ts", "src/b/reads.test.ts"]);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
});

test("ci.yml: the full legs run unless the draft is narrowed, and then under another name", () => {
  const ui = jobs.ui;
  const step = (name) => ui.steps.find((s) => String(s.name ?? "").startsWith(name));
  assert.equal(step("Unit tests, leg").if, "matrix.part == 'unit' && needs.changes.outputs.ui-scope != 'related'");
  assert.equal(step("Unit tests of a draft").if, "matrix.part == 'unit' && matrix.leg == 1 && needs.changes.outputs.ui-scope == 'related'");
  assert.match(ui.name, /needs\.changes\.outputs\.ui-scope == 'related' && ' nacrt'/);
  assert.equal(jobs.changes.outputs["ui-scope"], "${{ steps.nacrt.outputs.scope }}");
  assert.equal(jobs.changes.steps.find((s) => s.id === "nacrt").env.DRAFT, "${{ github.event.pull_request.draft }}");
});

test("a narrowed run never counts as ui for a later run on the same tree", () => {
  const job = (name, id) => ({ name, id, conclusion: "success" });
  const full = ["ui (checks)", "ui (unit 1/3)", "ui (unit 2/3)", "ui (unit 3/3)"].map(job);
  const narrowed = ["ui (checks)", "ui (unit 1/3 nacrt)", "ui (unit 2/3 nacrt)", "ui (unit 3/3 nacrt)"].map(job);
  assert.equal(groupGreen(full, "ui"), true);
  assert.equal(groupGreen(narrowed, "ui"), false);
});

test("what a draft leaves out runs in integrity on every event, from a full checkout", () => {
  const [checkout] = jobs.integrity.steps;
  assert.equal(checkout.with["sparse-checkout"], undefined);
  assert.equal(jobs.integrity.if, undefined);
  for (const file of ELSEWHERE) {
    const step = jobs.integrity.steps.find((s) => String(s.run ?? "").includes(`node --test ${file}`));
    assert.ok(step, `integrity runs ${file}`);
    assert.equal(step.if, undefined, file);
  }
});

test("a draft runs the timed tests of Lekta alone and leaves out what runs elsewhere", () => {
  const root = fileURLToPath(new URL("../..", import.meta.url));
  const { together, alone } = plan(root, [...ELSEWHERE, "test/unit/cuvari.test.js", "packages/lekta/tests/a.test.ts", "packages/ui/src/a.test.tsx"], []);
  assert.deepEqual(together.map((t) => t.dir).sort(), [".", "packages/ui"]);
  assert.deepEqual(alone.map((t) => t.dir), ["packages/lekta"]);
  assert.deepEqual(together.find((t) => t.dir === ".").args, ["--test", "test/unit/cuvari.test.js"]);
});
