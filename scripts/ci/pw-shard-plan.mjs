// CI-BRZ-WEB-SHARD: split the spec files of the app's Playwright run
// (packages/app/playwright.config.ts) across the shards of the CI job `app`
// by measured time instead of by test count.
//
// Playwright's --shard splits by the number of tests, and the tests differ
// a lot in time (a11y/screens.spec.ts alone is ~16 minutes of test time), so
// the six shards took 4:45 to 6:35 and the slowest one was the critical path
// of the workflow. Here every spec file costs its measured time (the sum of
// its test durations in the CI log, pw-shard-timings.json, the mean of a few
// runs) plus a fixed overhead; the files go, slowest first, to the shard with
// the least load (greedy, deterministic: ties by name and shard). A file the
// table does not know costs the median, so a new spec still runs, on exactly
// one shard.
//
// CI-BRZ-WEB-SHARD-12: a file heavier than one worker’s share or two minutes
// (three parallel workers per CI shard) is split into its tests,
// each costing the file's time over its test count, and the shard lists them
// as `file › title` lines. The titles come from Playwright's own list, so a
// new screen still runs, on exactly one shard. The plan checks that every
// listed file, or every test of a split file, is on exactly one shard before
// it prints anything.
//
// The files come from Playwright itself (`playwright test --list`), so the
// config's testMatch and testIgnore stay the only definition of the run.
// The shard's list goes to Playwright with --test-list, which matches the
// file of each line exactly as a path relative to the config's directory and
// the titles after it as a prefix of the test's title path.
//
// Usage:
//   node scripts/ci/pw-shard-plan.mjs <i/n>
//     prints the test list of shard i of n (a spec file or a `file › title`
//     per line, comment lines start with #). 1/1 is every file: that is how
//     ci:local runs it.
//   node scripts/ci/pw-shard-plan.mjs --timings <run>...
//     prints a new timing table from the logs of the `app` shards (list
//     reporter). Each <run> is a directory with the shard logs of one green
//     run, or one log file; a file's time is its mean over the runs it is in.
//     scripts/ci/pw-shard-refresh.mjs fetches the logs of the last green runs
//     on main and writes the table with it.
import { spawnSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, "..", "..");
export const APP = join(ROOT, "packages", "app");
export const TIMINGS = join(HERE, "pw-shard-timings.json");

// Loading and compiling one spec file, which the test times do not show.
export const FILE_OVERHEAD_MS = 500;

// The separator of a --test-list line. Playwright also splits a line on ">",
// so a title that holds "›" or ">" cannot be listed.
export const SEP = " › ";

/**
 * The lines a test list can name one test each by, from the tests' title
 * paths (describe titles, then the test title): at least two, no title
 * empty, padded or holding "›" or ">", no two paths equal and none a prefix of
 * another (a line matches every test under its path, so a prefix would run a
 * test twice). Otherwise null, and the file stays whole.
 */
export function splittable(paths) {
  if (!Array.isArray(paths) || paths.length < 2) return null;
  const ok = (t) => typeof t === "string" && t.length > 0 && t === t.trim() && !t.includes("›") && !t.includes(">");
  if (!paths.every((p) => Array.isArray(p) && p.length > 0 && p.every(ok))) return null;
  for (const a of paths) {
    for (const b of paths) {
      if (a !== b && a.length <= b.length && a.every((t, i) => t === b[i])) return null;
    }
  }
  return paths.map((p) => p.join(SEP)).sort();
}

/**
 * The shards: `files` spread over `count` shards by `timings` (ms per file).
 * A file heavier than one worker's share whose tests' title paths are in
 * `tests` (from --list) is split into `file › title` units, one per test.
 * Every file, or every test of a split file, is on exactly one shard; each
 * shard is sorted.
 */
export function plan(files, timings, count, tests = {}) {
  if (!Number.isInteger(count) || count < 1) throw new Error(`shard count: ${count}`);
  const unique = [...new Set(files)].sort();
  const valid = (ms) => typeof ms === "number" && Number.isFinite(ms) && ms >= 0;
  const known = unique.map((f) => timings[f]).filter(valid).sort((a, b) => a - b);
  const median = known[Math.floor(known.length / 2)] ?? 0;
  const fileCost = (f) => (valid(timings[f]) ? timings[f] : median) + FILE_OVERHEAD_MS;
  const share = unique.reduce((sum, f) => sum + fileCost(f), 0) / count;
  // A single large spec can monopolise a worker (e.g. css/jedno-pravilo).
  // Keep the local 1/1 run file-based and never split ambiguous title paths.
  // A long file can also cluster expensive operations on the same runner
  // even when it fits in a worker share (e.g. the typing benchmarks).
  const splitAbove = count === 1 ? share : Math.min(120_000, share / 3);
  const units = [];
  for (const f of unique) {
    const split = fileCost(f) > splitAbove ? splittable(tests[f]) : null;
    if (split) for (const t of split) units.push([`${f}${SEP}${t}`, fileCost(f) / split.length]);
    else units.push([f, fileCost(f)]);
  }
  const expected = units.map(([u]) => u).sort();
  const load = Array.from({ length: count }, () => 0);
  const estimates = Array(count).fill(0);
  const shards = Array.from({ length: count }, () => []);
  units.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
  for (const [unit, cost] of units) {
    let best = 0;
    for (let i = 1; i < count; i++) if (load[i] < load[best]) best = i;
    // Avoid concentrating the uncertainty of unmeasured specs on one runner.
    // Prefer fewer estimates only among shards within half a unit of the minimum.
    if (!valid(timings[unit.split(SEP)[0]])) {
      const limit = load[best] + cost / 2;
      for (let i = 0; i < count; i++) {
        if (load[i] <= limit && (estimates[i] < estimates[best] ||
            (estimates[i] === estimates[best] && load[i] < load[best]))) best = i;
      }
      estimates[best]++;
    }
    shards[best].push(unit);
    load[best] += cost;
  }
  const all = shards.flat().sort();
  if (all.length !== expected.length || all.some((u, i) => u !== expected[i])) {
    throw new Error("shard plan does not cover every file and split test exactly once");
  }
  return shards.map((s) => s.sort());
}

/** "i/n" -> [i, n], with 1 <= i <= n. */
export function parseShard(text) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(text ?? "");
  if (!m || Number(m[1]) > Number(m[2])) throw new Error(`shard must be i/n with 1 <= i <= n, got ${JSON.stringify(text)}`);
  return [Number(m[1]), Number(m[2])];
}

const posix = (path) => path.split("\\").join("/");

function checkReport(report) {
  if (report.errors?.length) {
    throw new Error(`playwright --list: ${report.errors.map((e) => e.message ?? String(e)).join("; ")}`);
  }
}

/** Spec files of a `playwright test --list --reporter=json` report, relative to the config's directory. */
export function filesOfReport(report) {
  checkReport(report);
  const files = new Set();
  const walk = (suite) => {
    if (suite.file && suite.specs?.length) files.add(posix(suite.file));
    for (const s of suite.suites ?? []) walk(s);
  };
  for (const s of report.suites ?? []) walk(s);
  if (files.size === 0) throw new Error("playwright --list found no spec file");
  return [...files].sort();
}

/**
 * Title paths of the tests of a --list report per spec file: the describe
 * titles, then the test title. A file's own suite is titled by its path,
 * which is not part of the title path.
 */
export function testsOfReport(report) {
  checkReport(report);
  const tests = {};
  const walk = (suite, path) => {
    for (const spec of suite.specs ?? []) (tests[posix(spec.file ?? suite.file)] ??= []).push([...path, spec.title]);
    for (const s of suite.suites ?? []) walk(s, [...path, s.title]);
  };
  for (const s of report.suites ?? []) walk(s, []);
  return tests;
}

/** The app's Playwright run as Playwright lists it (JSON report). */
export function listReport() {
  const env = { ...process.env };
  delete env.PLAYWRIGHT_JSON_OUTPUT_NAME;
  delete env.PLAYWRIGHT_JSON_OUTPUT_FILE;
  const r = spawnSync("pnpm", ["exec", "playwright", "test", "--list", "--reporter=json"], {
    cwd: APP,
    env,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    shell: process.platform === "win32",
  });
  if (r.status !== 0) throw new Error(`playwright --list exited ${r.status}: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

/** The spec files of the app's Playwright run, as Playwright lists them. */
export function listFiles() {
  return filesOfReport(listReport());
}

const UNIT_MS = { ms: 1, s: 1000, m: 60_000 };
// "  ✓   12 [chromium] › e2e/a.spec.ts:10:5 › title (1.2s)", also ✘ (failed) and - (skipped, no time).
const LINE = /[✓✘-]\s+\d+ \[[^\]]+\] › ([^:]+):\d+:\d+ › .*?(?:\((\d+(?:\.\d+)?)(ms|s|m)\))?\s*$/;

/** Test time per spec file (ms) from list-reporter output; a file with only skipped tests is 0. */
export function timingsOfLog(text) {
  const sums = {};
  for (const line of text.split("\n")) {
    const m = LINE.exec(line);
    if (!m) continue;
    sums[m[1]] = (sums[m[1]] ?? 0) + (m[2] ? Number(m[2]) * UNIT_MS[m[3]] : 0);
  }
  return Object.fromEntries(Object.entries(sums).sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, ms]) => [f, Math.round(ms)]));
}

/**
 * The timing table of several runs, each the text of all its shard logs:
 * per file, the mean of its time over the runs it is in (a sum over the runs
 * would count a file once per run).
 */
export function timingsOfRuns(runs) {
  const sums = {};
  const seen = {};
  for (const text of runs) {
    for (const [f, ms] of Object.entries(timingsOfLog(text))) {
      sums[f] = (sums[f] ?? 0) + ms;
      seen[f] = (seen[f] ?? 0) + 1;
    }
  }
  return Object.fromEntries(Object.keys(sums).sort().map((f) => [f, Math.round(sums[f] / seen[f])]));
}

/** The text of one run: every file of a directory of shard logs, or one log file. */
export function readRun(path) {
  if (!statSync(path).isDirectory()) return readFileSync(path, "utf8");
  return readdirSync(path).sort().map((f) => readFileSync(join(path, f), "utf8")).join("\n");
}

function main(argv) {
  if (argv[0] === "--timings") {
    if (argv.length < 2) throw new Error("usage: node scripts/ci/pw-shard-plan.mjs --timings <run directory or log>...");
    const all = timingsOfRuns(argv.slice(1).map(readRun));
    process.stdout.write(`${JSON.stringify(all, null, 2)}\n`);
    return;
  }
  const [index, count] = parseShard(argv[0]);
  const timings = JSON.parse(readFileSync(TIMINGS, "utf8"));
  const report = listReport();
  const files = filesOfReport(report);
  const tests = testsOfReport(report);
  const shards = plan(files, timings, count, tests);
  const mine = shards[index - 1];
  const unknown = files.filter((f) => timings[f] === undefined);
  const whole = mine.filter((u) => !u.includes(SEP));
  const split = mine.length - whole.length;
  const ms = mine.reduce((sum, u) => {
    const f = u.split(SEP)[0];
    return sum + (timings[f] ?? 0) / (u === f ? 1 : tests[f].length);
  }, 0);
  const of = split ? ` and ${split} test(s) of a split file` : "";
  process.stderr.write(`shard ${index}/${count}: ${whole.length} of ${files.length} spec files${of}, ~${Math.round(ms / 1000)} s of measured test time\n`);
  if (unknown.length) process.stderr.write(`not in pw-shard-timings.json (cost the median): ${unknown.join(", ")}\n`);
  process.stdout.write([`# shard ${index}/${count} (scripts/ci/pw-shard-plan.mjs)`, ...mine].map((l) => `${l}\n`).join(""));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`pw-shard-plan: ${e.message}\n`);
    process.exit(1);
  }
}
