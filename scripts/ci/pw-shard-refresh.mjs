// CI-BRZ-WEB-SHARD-12: refresh scripts/ci/pw-shard-timings.json from the CI
// logs of the last green runs on main, so the shard plan keeps up with the
// tests. Run by hand (it needs gh with read access to the repository) and
// commit the table in a pull request of its own; CI never writes it.
//
// It takes the green CI runs of pushes to main, newest first, downloads the
// logs of their `app (i/n)` jobs (one directory per run), and writes the
// table with pw-shard-plan.mjs: per spec file the mean of its time over the
// runs it is in, only files Playwright lists now.
//
// Usage:
//   node scripts/ci/pw-shard-refresh.mjs [runs]
//     runs: how many green runs on main to use (default 3).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { TIMINGS, listFiles, readRun, timingsOfRuns } from "./pw-shard-plan.mjs";

const REPO = "ductura/Institution_front_web_chrome";
const APP_JOB = /^app \(\d+\/\d+\)$/;

const gh = (args) =>
  execFileSync("gh", args, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] });

/** The table for the given runs' logs, only for `files` (spec files Playwright lists now). */
export function tableOf(runs, files) {
  const keep = new Set(files);
  return Object.fromEntries(Object.entries(timingsOfRuns(runs)).filter(([f]) => keep.has(f)));
}

/** The log of a job without the timestamp GitHub puts before every line and without terminal colours. */
export const stripStamps = (text) => text.replace(/\x1b\[[0-9;]*m/g, "").replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /gm, "");

function main(argv) {
  const count = Number(argv[0] ?? 3);
  if (!Number.isInteger(count) || count < 1) throw new Error(`runs must be a positive integer, got ${argv[0]}`);
  const runs = JSON.parse(
    gh(["run", "list", "-R", REPO, "--workflow", "ci.yml", "--branch", "main", "--event", "push", "--status", "success", "--limit", "20", "--json", "databaseId"]),
  );
  const dir = mkdtempSync(join(tmpdir(), "pw-shard-refresh-"));
  try {
    const used = [];
    for (const { databaseId } of runs) {
      if (used.length === count) break;
      const jobs = JSON.parse(gh(["api", "--paginate", "--slurp", `repos/${REPO}/actions/runs/${databaseId}/jobs?per_page=100`]))
        .flatMap((page) => page.jobs)
        .filter((j) => APP_JOB.test(j.name) && j.conclusion === "success");
      if (jobs.length === 0) continue; // a run without app changes skips the job
      const runDir = join(dir, String(databaseId));
      mkdirSync(runDir);
      for (const j of jobs) writeFileSync(join(runDir, `${j.id}.log`), stripStamps(gh(["api", "--allow-escape-sequences", `repos/${REPO}/actions/jobs/${j.id}/logs`])));
      used.push(runDir);
    }
    if (used.length === 0) throw new Error("no green run on main with app jobs");
    const table = tableOf(used.map(readRun), listFiles());
    writeFileSync(TIMINGS, `${JSON.stringify(table, null, 2)}\n`);
    process.stderr.write(`pw-shard-timings.json: ${Object.keys(table).length} files from ${used.length} run(s)\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`pw-shard-refresh: ${e.message}\n`);
    process.exit(1);
  }
}
