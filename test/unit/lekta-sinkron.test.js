// LEKTA-D1-SINKRON-PIN (DAN-1626): the workflow that keeps packages/lekta on Lekta's newest tag.
// It only reads the public Lekta repository, uses no secret and no token, applies the tag with the
// repository's own script and keeps the change as an artifact only after the package's guards pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const text = readFileSync(".github/workflows/lekta-sinkron.yml", "utf8");
const code = text.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
const runBlocks = [...code.matchAll(/^(\s*)run: \|\n((?:\1\s+.*\n?)+)|^\s*run: (.+)$/gm)].map((m) => m[2] ?? m[3]);

test("it uses no secret and no token", () => {
  assert.doesNotMatch(text, /secrets\.|GITHUB_TOKEN|github\.token|GH_TOKEN/);
});

test("it starts only on a schedule or by hand, never from a pull request", () => {
  assert.match(code, /^\s*schedule:/m);
  assert.match(code, /^\s*workflow_dispatch:/m);
  assert.doesNotMatch(code, /pull_request/);
});

test("it reads Lekta from its public repository", () => {
  assert.match(code, /git clone [^\n]*https:\/\/github\.com\/danielrisavi77-create\/Lekta\.git/);
});

test("it only reads: contents read, nothing writes, no job widens it", () => {
  assert.match(code, /^permissions:\n {2}contents: read\n/m);
  assert.equal(code.match(/permissions:/g).length, 1);
  assert.doesNotMatch(code, /:\s*["']?write\b|write-all|read-all/);
  assert.match(code, /actions\/checkout@\S+[^\n]*\n\s+with: \{ persist-credentials: false \}/);
});

test("it neither pushes nor opens a pull request", () => {
  assert.doesNotMatch(code, /git push|gh pr create|gh workflow run|git commit/);
});

test("a tag must be vX.Y.Z and match Lekta's package.json", () => {
  assert.match(code, /\^v\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$/);
  assert.match(code, /show "\$tag:package\.json"/);
});

test("the tag is applied with scripts/lekta-sinkron.mjs --primijeni", () => {
  assert.match(code, /node scripts\/lekta-sinkron\.mjs --lekta "\$RUNNER_TEMP\/lekta" --sha "\$SHA" --primijeni/);
});

test("the package's guards run before the patch is kept", () => {
  const guards = code.indexOf("ductura/pin.test.ts ductura/uvozi.test.ts ductura/jednakost.test.ts");
  const client = code.indexOf("vitest run no-direct-api.test.ts");
  const patch = code.indexOf("git diff --binary -- packages/lekta");
  const upload = code.indexOf("actions/upload-artifact@");
  assert.ok(guards > 0 && client > 0 && patch > 0 && upload > 0);
  assert.ok(guards < patch && client < patch && patch < upload);
});

test("the artifact carries the patch and the commits it belongs to", () => {
  assert.match(code, /name: lekta-sinkron-\$\{\{ steps\.tag\.outputs\.tag \}\}/);
  assert.match(code, /echo "lekta=\$SHA"; echo "base=\$\(git rev-parse HEAD\)"/);
  assert.match(code, /if-no-files-found: error/);
  assert.match(code, /branch="lekta\/sinkron-\$tag"/);
});

test("inputs and step outputs reach shell code only through env", () => {
  assert.ok(runBlocks.length > 0);
  for (const r of runBlocks) assert.doesNotMatch(r, /\$\{\{/, r);
});
