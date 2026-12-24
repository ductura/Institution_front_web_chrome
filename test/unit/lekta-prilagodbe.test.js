// DAN-1626: a patch that no longer fits a Lekta release names the file and changes nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { primijeniPrilagodbe } from "../../scripts/lekta-prilagodbe.mjs";

const block = (file) => `diff --git a/a/${file} b/b/${file}\n--- a/a/${file}\n+++ b/b/${file}\n@@ -1 +1 @@\n-old\n+new\n`;

function run(files) {
  const dir = mkdtempSync(path.join(tmpdir(), "lekta-prilagodbe-"));
  try {
    writeFileSync(path.join(dir, "p.patch"), block("one.ts") + block("two.ts"));
    for (const [name, body] of Object.entries(files)) writeFileSync(path.join(dir, name), body);
    let error = "";
    try {
      primijeniPrilagodbe(path.join(dir, "p.patch"), dir);
    } catch (e) {
      error = e.message;
    }
    return { error, after: Object.fromEntries(Object.keys(files).map((name) => [name, readFileSync(path.join(dir, name), "utf8")])) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("a patch that fits is applied", () => {
  assert.deepEqual(run({ "one.ts": "old\n", "two.ts": "old\n" }), { error: "", after: { "one.ts": "new\n", "two.ts": "new\n" } });
});

test("a change Lekta adopted is named, and no file is changed", () => {
  const r = run({ "one.ts": "old\n", "two.ts": "new\n" });
  assert.match(r.error, /ne primjenjuje na ovo izdanje: two\.ts\./);
  assert.match(r.error, /usvojila/);
  assert.deepEqual(r.after, { "one.ts": "old\n", "two.ts": "new\n" });
});

test("a file Lekta removed is named", () => {
  assert.match(run({ "one.ts": "old\n" }).error, /izdanje: two\.ts\./);
});

test("every file that does not fit is named", () => {
  assert.match(run({ "one.ts": "new\n", "two.ts": "new\n" }).error, /izdanje: one\.ts, two\.ts\./);
});
