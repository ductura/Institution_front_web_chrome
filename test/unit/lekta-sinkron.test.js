// LEKTA-D1-SINKRON-PIN (DAN-1626): the workflow that keeps packages/lekta on Lekta's newest tag.
// It only reads the public Lekta repository, uses no secret, applies the tag with the repository's
// own script and pushes nothing until the package's guards pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const text = readFileSync(".github/workflows/lekta-sinkron.yml", "utf8");
const code = text.split("\n").filter((l) => !/^\s*#/.test(l)).join("\n");
const runBlocks = [...code.matchAll(/^(\s*)run: \|\n((?:\1\s+.*\n?)+)|^\s*run: (.+)$/gm)].map((m) => m[2] ?? m[3]);

test("it uses no secret", () => {
  assert.doesNotMatch(code, /secrets\./);
});

test("it starts only on a schedule or by hand, never from a pull request", () => {
  assert.match(code, /^\s*schedule:/m);
  assert.match(code, /^\s*workflow_dispatch:/m);
  assert.doesNotMatch(code, /pull_request/);
});

test("it reads Lekta from its public repository", () => {
  assert.match(code, /git clone [^\n]*https:\/\/github\.com\/danielrisavi77-create\/Lekta\.git/);
});

test("the workflow reads by default and the job writes only contents", () => {
  assert.match(code, /^permissions:\n\s+contents: read\n/m);
  const job = code.match(/^ {4}permissions:\n((?: {6}\S.*\n)+)/m);
  assert.ok(job, "job permissions");
  assert.deepEqual(job[1].trim().split("\n").map((l) => l.trim()).sort(), ["contents: write"]);
});

test("a tag must be vX.Y.Z and match Lekta's package.json", () => {
  assert.match(code, /\^v\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$/);
  assert.match(code, /show "\$tag:package\.json"/);
});

test("the tag is applied with scripts/lekta-sinkron.mjs --primijeni", () => {
  assert.match(code, /node scripts\/lekta-sinkron\.mjs --lekta "\$RUNNER_TEMP\/lekta" --sha "\$SHA" --primijeni/);
});

test("the package's guards run before anything is pushed", () => {
  const guards = code.indexOf("ductura/pin.test.ts ductura/uvozi.test.ts ductura/jednakost.test.ts");
  const client = code.indexOf("vitest run no-direct-api.test.ts");
  const push = code.indexOf("push origin");
  assert.ok(guards > 0 && client > 0 && push > 0);
  assert.ok(guards < push && client < push);
});

test("it opens no pull request, and only the push step holds the token", () => {
  assert.doesNotMatch(code, /gh pr create|GH_TOKEN/);
  assert.match(code, /actions\/checkout@\S+[^\n]*\n\s+with: \{ persist-credentials: false \}/);
  assert.equal(code.match(/github\.token/g)?.length, 1);
  const step = code.slice(code.lastIndexOf("- if:"));
  assert.match(step, /PUSH_TOKEN: \$\{\{ github\.token \}\}/);
  assert.match(step, /git push|push origin/);
});

test("inputs and step outputs reach shell code only through env", () => {
  assert.ok(runBlocks.length > 0);
  for (const r of runBlocks) assert.doesNotMatch(r, /\$\{\{/, r);
});

test("it never pushes to main and never forces", () => {
  assert.doesNotMatch(code, /push[^\n]*(--force|-f\b|\bmain\b)/);
  assert.match(code, /push origin "HEAD:refs\/heads\/\$BRANCH"/);
  assert.match(code, /branch="lekta\/sinkron-\$tag"/);
});
