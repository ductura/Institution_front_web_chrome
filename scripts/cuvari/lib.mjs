import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, posix } from "node:path";

/** Folders with their own vitest config; every other listed file runs under node --test. */
export const VITEST = ["src/client", "src/components", "packages/app", "packages/editor-core", "packages/lekta", "packages/ui", "catalog", "scripts/forbidden-terms"];

const TEST_FILE = /\.test\.(?:[cm]?[jt]s|[jt]sx)$/;
const WALKS = /\b(?:readdirSync|readdir|globSync|opendirSync)\s*\(|['"]ls-files['"]|import\.meta\.glob/;
const HELPER_IMPORT = /(?:from|import\()\s*["'](\.{1,2}\/[^"']+)["']/g;

/** Tests of src/components that its vitest config excludes until they are ported. */
const notPorted = (root) => {
  const path = join(root, "src/components/vitest.nezaporteno.json");
  if (!existsSync(path)) return new Set();
  return new Set(Object.values(JSON.parse(readFileSync(path, "utf8")).skupine).flat().map((f) => `src/components/${f}`));
};

export const expand = (root, patterns) =>
  [...new Set(patterns.flatMap((p) => globSync(p, { cwd: root, exclude: (e) => /(^|[\\/])node_modules$/.test(e.name ?? e) })))]
    .map((f) => f.replaceAll("\\", "/"))
    .sort();

/** Every test file of the checkout, tracked or new. */
const testFiles = (root) =>
  execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: root, maxBuffer: 1 << 28 })
    .toString()
    .split("\0")
    .filter((f) => TEST_FILE.test(f) && existsSync(join(root, f)));

/** True when the test walks files itself or through a helper in scripts/ that it imports. */
const walks = (root, file) => {
  const code = readFileSync(join(root, file), "utf8");
  if (WALKS.test(code)) return true;
  return [...code.matchAll(HELPER_IMPORT)].some(([, spec]) => {
    const target = posix.join(dirname(file).replaceAll("\\", "/"), spec);
    if (!target.startsWith("scripts/")) return false;
    const path = [target, `${target}.ts`, `${target}.mjs`].find((p) => /\.[cm]?[jt]s$/.test(p) && existsSync(join(root, p)));
    return path !== undefined && WALKS.test(readFileSync(join(root, path), "utf8"));
  });
};

export const unlisted = (root, lists) => {
  const listed = new Set(expand(root, lists.flat()));
  const skipped = notPorted(root);
  return testFiles(root).filter((f) => !listed.has(f) && !skipped.has(f) && walks(root, f));
};

/** Listed files split by runner: one group per vitest folder, the rest under node. */
export const groups = (files) => {
  const out = new Map();
  for (const file of files) {
    const dir = VITEST.find((d) => file.startsWith(`${d}/`)) ?? ".";
    if (!out.has(dir)) out.set(dir, []);
    out.get(dir).push(dir === "." ? file : file.slice(dir.length + 1));
  }
  return out;
};

/** The vitest of a folder, started with node: `pnpm exec` run side by side races on its workspace state. */
export const vitestBin = (root, dir) => join(dirname(createRequire(join(root, dir, "package.json")).resolve("vitest/package.json")), "vitest.mjs");
