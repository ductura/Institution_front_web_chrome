// CI-BRZ-WEB-SHARD: split the spec files of the app's Playwright run
// (packages/app/playwright.config.ts) across the shards of the CI job `app`
// by measured time instead of by test count.
//
// Playwright's --shard splits by the number of tests, and the tests differ
// a lot in time (a11y/screens.spec.ts alone is ~8 minutes of test time), so
// the six shards took 4:45 to 6:35 and the slowest one was the critical path
// of the workflow. Here every spec file costs its measured time (the sum of
// its test durations in the CI log, pw-shard-timings.json, the mean of a few
// runs) plus a fixed overhead; the files go, slowest first, to the shard with
// the least load (greedy, deterministic: ties by name and shard). A file the
// table does not know costs the median, so a new spec still runs, on exactly
// one shard. The plan checks that every listed file is on exactly one shard
// before it prints anything.
//
// The files come from Playwright itself (`playwright test --list`), so the
// config's testMatch and testIgnore stay the only definition of the run.
// The shard's files go to Playwright with --test-list, which matches each
// line exactly as a path relative to the config's directory.
//
// Usage:
//   node scripts/ci/pw-shard-plan.mjs <i/n>
//     prints the test list of shard i of n (one spec file per line, comment
//     lines start with #). 1/1 is every file: that is how ci:local runs it.
//   node scripts/ci/pw-shard-plan.mjs --timings <job log>...
//     prints a new timing table from the logs of the `app` shards (list
//     reporter); run it on the logs of a few green runs and keep the mean.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(HERE, "..", "..");
export const APP = join(ROOT, "packages", "app");
export const TIMINGS = join(HERE, "pw-shard-timings.json");

// Loading and compiling one spec file, which the test times do not show.
export const FILE_OVERHEAD_MS = 500;

/**
 * The shards: `files` spread over `count` shards by `timings` (ms per file).
 * Every file is on exactly one shard; each shard is sorted by name.
 */
export function plan(files, timings, count) {
  if (!Number.isInteger(count) || count < 1) throw new Error(`shard count: ${count}`);
  const unique = [...new Set(files)].sort();
  const valid = (ms) => typeof ms === "number" && Number.isFinite(ms) && ms >= 0;
  const known = unique.map((f) => timings[f]).filter(valid).sort((a, b) => a - b);
  const median = known[Math.floor(known.length / 2)] ?? 0;
  const cost = (f) => (valid(timings[f]) ? timings[f] : median) + FILE_OVERHEAD_MS;
  const load = Array.from({ length: count }, () => 0);
  const shards = Array.from({ length: count }, () => []);
  const order = [...unique].sort((a, b) => cost(b) - cost(a) || (a < b ? -1 : 1));
  for (const f of order) {
    let best = 0;
    for (let i = 1; i < count; i++) if (load[i] < load[best]) best = i;
    shards[best].push(f);
    load[best] += cost(f);
  }
  const all = shards.flat().sort();
  if (all.length !== unique.length || all.some((f, i) => f !== unique[i])) {
    throw new Error("shard plan does not cover every file exactly once");
  }
  return shards.map((s) => s.sort());
}

/** "i/n" -> [i, n], with 1 <= i <= n. */
export function parseShard(text) {
  const m = /^([1-9]\d*)\/([1-9]\d*)$/.exec(text ?? "");
  if (!m || Number(m[1]) > Number(m[2])) throw new Error(`shard must be i/n with 1 <= i <= n, got ${JSON.stringify(text)}`);
  return [Number(m[1]), Number(m[2])];
}

/** Spec files of a `playwright test --list --reporter=json` report, relative to the config's directory. */
export function filesOfReport(report) {
  if (report.errors?.length) {
    throw new Error(`playwright --list: ${report.errors.map((e) => e.message ?? String(e)).join("; ")}`);
  }
  const files = new Set();
  const walk = (suite) => {
    if (suite.file && suite.specs?.length) files.add(suite.file.split("\\").join("/"));
    for (const s of suite.suites ?? []) walk(s);
  };
  for (const s of report.suites ?? []) walk(s);
  if (files.size === 0) throw new Error("playwright --list found no spec file");
  return [...files].sort();
}

/** The spec files of the app's Playwright run, as Playwright lists them. */
export function listFiles() {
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
  return filesOfReport(JSON.parse(r.stdout));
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

function main(argv) {
  if (argv[0] === "--timings") {
    if (argv.length < 2) throw new Error("usage: node scripts/ci/pw-shard-plan.mjs --timings <job log>...");
    const all = timingsOfLog(argv.slice(1).map((f) => readFileSync(f, "utf8")).join("\n"));
    process.stdout.write(`${JSON.stringify(all, null, 2)}\n`);
    return;
  }
  const [index, count] = parseShard(argv[0]);
  const timings = JSON.parse(readFileSync(TIMINGS, "utf8"));
  const files = listFiles();
  const shards = plan(files, timings, count);
  const mine = shards[index - 1];
  const unknown = files.filter((f) => timings[f] === undefined);
  const seconds = Math.round(mine.reduce((sum, f) => sum + (timings[f] ?? 0), 0) / 1000);
  process.stderr.write(`shard ${index}/${count}: ${mine.length} of ${files.length} spec files, ~${seconds} s of measured test time\n`);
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
