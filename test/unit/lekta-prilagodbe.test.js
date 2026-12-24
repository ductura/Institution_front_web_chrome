// DAN-1626: a patch that no longer fits a Lekta release names the file and changes nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

/** Runs the repository's own lekta-sinkron.mjs --primijeni in an invented repository against an invented Lekta. */
function sync(release) {
  const dir = mkdtempSync(path.join(tmpdir(), "lekta-sinkron-"));
  try {
    const lekta = path.join(dir, "lekta"), web = path.join(dir, "web"), pkg = path.join(web, "packages/lekta"), tmp = path.join(dir, "tmp");
    for (const d of [path.join(lekta, "src/analysis"), path.join(web, "scripts"), path.join(pkg, "src/analysis"), tmp]) mkdirSync(d, { recursive: true });
    for (const name of ["lekta-sinkron.mjs", "lekta-popis.mjs", "lekta-prilagodbe.mjs"]) cpSync(`scripts/${name}`, path.join(web, "scripts", name));
    writeFileSync(path.join(lekta, "src/analysis/one.ts"), release);
    const git = (...a) => execFileSync("git", ["-C", lekta, "-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false", ...a], { encoding: "utf8" }).trim();
    git("init", "-q");
    git("add", "src");
    git("commit", "-q", "-m", "release");
    const files = {
      "LEKTA-PIN.json": JSON.stringify({ sha: "before" }),
      "PRILAGODBE.patch": block("src/analysis/one.ts"),
      "src/analysis/one.ts": "package\n",
      "src/analysis/gone.ts": "package\n",
    };
    for (const [name, body] of Object.entries(files)) writeFileSync(path.join(pkg, name), body);
    const r = spawnSync(process.execPath, ["scripts/lekta-sinkron.mjs", "--lekta", lekta, "--sha", git("rev-parse", "HEAD"), "--primijeni"], {
      cwd: web, encoding: "utf8", env: { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
    });
    const now = {};
    for (const name of Object.keys(files)) {
      try { now[name] = readFileSync(path.join(pkg, name), "utf8"); } catch { now[name] = null; }
    }
    return { status: r.status, log: r.stdout + r.stderr, files, now, left: readdirSync(tmp) };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("the sync leaves the package, the pin and no temporary folder behind when the patch does not fit", () => {
  const r = sync("adopted\n");
  assert.equal(r.status, 1, r.log);
  assert.match(r.log, /izdanje: src\/analysis\/one\.ts\./);
  assert.deepEqual(r.now, r.files);
  assert.deepEqual(r.left, []);
});

test("the same sync changes the package when the patch fits", () => {
  const r = sync("old\n");
  assert.equal(r.now["src/analysis/one.ts"], "new\n", r.log);
  assert.equal(r.now["src/analysis/gone.ts"], null);
  assert.notEqual(r.now["LEKTA-PIN.json"], r.files["LEKTA-PIN.json"]);
});
