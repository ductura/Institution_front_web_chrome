import { execFileSync, spawn } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { totalmem } from "node:os";
import { dirname, join, posix } from "node:path";

/** Folders with their own vitest config; every other listed file runs under node --test. */
export const VITEST = [
  "packages/app", "packages/dodatak-word", "packages/editor-core", "packages/lekta", "packages/ui", "catalog",
  "src/client", "src/components", "src/domain", "src/lib", "src/platform", "scripts/forbidden-terms",
];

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
export const testFiles = (root) =>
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

const seconds = (since) => ((Date.now() - since) / 1000).toFixed(1);

const start = (root, { label, dir, args }) =>
  new Promise((resolve) => {
    const since = Date.now();
    const command = dir === "." ? args : [vitestBin(root, dir), ...args];
    const child = spawn(process.execPath, command, { cwd: join(root, dir) });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    const done = (code) => {
      if (code !== 0) console.log(output);
      console.log(`${code === 0 ? "ok  " : "FAIL"} ${label}, ${seconds(since)} s`);
      resolve(code === 0);
    };
    child.on("error", (error) => {
      output += error.message;
      done(1);
    });
    child.on("close", done);
  });

/**
 * Runs the tasks side by side, then `alone` one at a time; a passing one prints
 * one line, a failing one its whole output.
 */
export const runAll = async (root, tasks, name, alone = []) => {
  const since = Date.now();
  const results = await Promise.all(tasks.map((task) => start(root, task)));
  for (const task of alone) results.push(await start(root, task));
  console.log(`${name}: ${results.filter(Boolean).length} of ${results.length} groups passed, ${seconds(since)} s`);
  return results.every(Boolean);
};

/** Outside CI, a machine under 24 GB runs out of memory with more than two vitest workers. */
export const workers = (env = process.env, memory = totalmem()) => (!env.CI && memory < 24 * 2 ** 30 ? ["--maxWorkers=2"] : []);

// The groups share the machine, so a slow test is not a failing one.
const TIMEOUT = "--testTimeout=60000";

/** One task per runner for the given test files. */
export const tasksFor = (files, what = "") =>
  [...groups(files)].map(([dir, list]) => ({
    label: `${dir === "." ? "node --test" : dir}${what}: ${list.length} files`,
    dir,
    args: dir === "." ? ["--test", ...list] : ["run", TIMEOUT, ...workers(), "--passWithNoTests", ...list],
  }));

/**
 * `vitest related` of the changed files in every folder: imports cross the
 * packages. Each takes all workers, so they run alone or memory runs out.
 */
export const relatedTasks = (root, changed) =>
  VITEST.map((dir) => ({
    label: `${dir} related`,
    dir,
    args: ["related", "--run", TIMEOUT, ...workers(), "--passWithNoTests", ...changed.map((f) => join(root, f))],
  }));
