#!/usr/bin/env node
// The unit tests of a draft pull request (ci.yml, unit-legs): in each given
// package the tests Vitest ties to the change through imports (--changed),
// plus every test that reads the tree. Vitest sees only imports, so a guard
// such as teacher-student-border.test.ts, which scans other files, would be
// missed. Guards are found here by what they use, not by a list: a test counts
// when it, or a module it reaches by relative imports, can read files or start
// a process. Leaving draft runs every test.
//
// Usage: node scripts/ci/draft-tests.mjs <base commit> <package path>...
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const READS = /["'](node:)?(fs|fs\/promises|child_process)["']|import\.meta\.glob/;
const IMPORTS = /(?:\bfrom|\bimport|\bimport\s*\(|\brequire\s*\()\s*["'](\.{1,2}\/[^"']+)["']/g;
const ENDS = ["", ".ts", ".tsx", ".mts", ".mjs", ".js", "/index.ts", "/index.tsx", "/index.mjs", "/index.js"];
const TEST = /\.test\.(ts|tsx|mts)$/;

const isFile = (path) => existsSync(path) && statSync(path).isFile();

/** The source file a relative import names, or null (a style, a picture, a missing file). */
function resolveImport(from, name) {
  const path = resolve(dirname(from), name.replace(/\?.*$/, ""));
  const hit = [...ENDS.map((end) => path + end), path.replace(/\.js$/, ".ts")].find(isFile);
  return hit && /\.(ts|tsx|mts|mjs|js)$/.test(hit) ? hit : null;
}

/** The files of `tests` that read the tree, themselves or through relative imports. */
export function treeReaders(tests) {
  const parsed = new Map();
  const parse = (file) => {
    if (!parsed.has(file)) {
      const text = readFileSync(file, "utf8");
      parsed.set(file, {
        reads: READS.test(text),
        imports: [...text.matchAll(IMPORTS)].map((m) => resolveImport(file, m[1])).filter(Boolean),
      });
    }
    return parsed.get(file);
  };
  return tests.filter((test) => {
    const seen = new Set([resolve(test)]);
    for (const file of seen) {
      const { reads, imports } = parse(file);
      if (reads) return true;
      for (const next of imports) seen.add(next);
    }
    return false;
  });
}

function run(cmd, args, cwd, stdio) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio });
  if (r.error) throw r.error;
  return r;
}

/** The test files of the package in `dir`, relative to it, as Vitest lists them. */
function listed(dir, ...flags) {
  const r = run("pnpm", ["exec", "vitest", "list", "--filesOnly", "--json", ...flags], dir, ["ignore", "pipe", "inherit"]);
  if (r.status !== 0) throw new Error(`${dir}: vitest list failed`);
  const start = r.stdout.indexOf("[");
  const files = start < 0 ? [] : JSON.parse(r.stdout.slice(start));
  return files.map((entry) => relative(dir, entry.file).split("\\").join("/"));
}

function main([base, ...packages]) {
  if (!base || !packages.length) throw new Error("usage: draft-tests.mjs <base commit> <package path>...");
  let failed = false;
  for (const name of packages) {
    const dir = resolve(name);
    const manifest = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const script = manifest.scripts?.test;
    if (script === undefined) continue;
    if (!/^vitest run( --coverage)?$/.test(script)) throw new Error(`${name}: the test script is not plain Vitest`);
    const all = listed(dir).filter((file) => TEST.test(file));
    const guards = new Set(treeReaders(all.map((file) => join(dir, file))).map((file) => relative(dir, file).split("\\").join("/")));
    const affected = new Set(listed(dir, "--changed", base));
    const files = all.filter((file) => guards.has(file) || affected.has(file));
    console.log(`${manifest.name}: ${files.length} of ${all.length} test files (${affected.size} affected, ${guards.size} that read the tree)`);
    if (!files.length) continue;
    if (run("pnpm", ["exec", "vitest", "run", ...files], dir, "inherit").status !== 0) failed = true;
  }
  if (failed) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(process.argv.slice(2));
