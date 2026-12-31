// Advisory only. Never feed an impact subset to ci-ok or the tree reuse marker.
import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { TIMINGS, listFiles } from "./pw-shard-plan.mjs";

const features = [
  ["student", /^(src\/components\/student\/(MyAssignments|StudentHome|my-assignments-read|AssignmentNotice)|packages\/app\/src\/host\/student\/home\/)/, /^(student-|mentorstvo-zadaci|phase13-student)/],
  ["teacher", /^src\/components\/teacher\/(TeacherComments\.|comments\/|comment-place\.|selection\.)/, /^(teacher-|nastavnik-|brojac-komentara|editor-|student-)/],
  ["editor", /^(packages\/editor-core\/src\/|src\/components\/editor\/|packages\/app\/src\/host\/editor\/)/, /^(editor-|student-|teacher-|mentor|replay|offline)/],
];

export function impact(paths, files, timings) {
  const full = { groups: ["full"], selected: files };
  if (!paths.length) return full;
  const groups = new Set();
  const picked = new Set();
  for (const path of paths) {
    if (path.startsWith("packages/app/") && files.includes(path.slice(13))) {
      groups.add("spec");
      picked.add(path.slice(13));
      continue;
    }
    const match = features.find(([, pattern]) => pattern.test(path));
    if (!match) return full;
    const [name, , tests] = match;
    const relevant = files.filter(f => tests.test(f.split("/").at(-1)));
    if (!relevant.length) return full;
    groups.add(name);
    relevant.forEach(f => picked.add(f));
  }
  // Also exercise unmeasured specs and shared accessibility checks.
  return { groups: [...groups], selected: files.filter(f =>
    picked.has(f) || !Object.hasOwn(timings, f) || f.startsWith("e2e/a11y/")) };
}

// Only public, same-repository metadata. This is a load estimate, not a reservation.
// Leave 20 slots for the rest of the workflow. Round down to a supported
// complete width. Full main/trains retain their 24-shard floor under load.
export function matrix(others, regularPR = false) {
  const count = others === "busy" ? (regularPR ? 20 : 24)
    : !Number.isSafeInteger(others) || others < 0 ? 24
    : others <= 4 ? 36 : others <= 8 ? 32 : others <= 12 ? 28
    : regularPR && others >= 24 ? 20 : 24;
  return Array.from({ length: count }, (_, i) => (i + 1) + "/" + count);
}

function git(...args) {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 }).split("\0").filter(Boolean);
}

export async function otherJobs(repo, runId, request = fetch) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^\d+$/.test(runId)) return null;
  const signal = AbortSignal.timeout(3000);
  async function get(path) {
    const response = await request(`https://api.github.com/repos/${repo}/actions/${path}`, { signal });
    if (!response.ok) throw new Error("load unavailable");
    return response.json();
  }
  try {
    const { workflow_runs: runs } = await get("runs?per_page=50");
    const active = runs.filter(r => String(r.id) !== runId && ["queued", "in_progress"].includes(r.status));
    // Do not make an unbounded number of requests during a burst.
    // Five active CI runs already imply contention even before fan-out.
    if (active.filter(run => run.name === "CI").length >= 5) return "busy";
    if (active.length > 4) return null;
    const counts = await Promise.all(active.map(async run => {
      const { jobs, total_count } = await get(`runs/${run.id}/jobs?per_page=100`);
      if (jobs.length !== total_count) throw new Error("partial job list");
      const pending = jobs.filter(job => ["queued", "in_progress"].includes(job.status));
      // Concurrent PRs can both sample before either app matrix exists.
      // Count a CI run still preparing its fan-out as at least 24 jobs.
      // Do not reserve again once build completes or the matrix appears.
      const preparing = run.name === "CI" &&
        (jobs.length === 0 || pending.some(j => j.name === "changes" || j.name === "build" || (j.name === "quick" && jobs.length === 1))) &&
        !jobs.some(j => j.name?.startsWith("app ("));
      return preparing ? Math.max(24, pending.length) : pending.length;
    }));
    return counts.reduce((a, b) => a + b, 0);
  } catch {
    return null;
  }
}

async function main(base) {
  const env = process.env;
  const ci = !!env.GITHUB_OUTPUT;
  if (base === "--capacity") {
    const others = env.SAMPLE_APP_LOAD === "true"
      ? await otherJobs(env.GITHUB_REPOSITORY, env.GITHUB_RUN_ID) : null;
    const shards = matrix(others, env.REGULAR_PR === "true");
    appendFileSync(env.GITHUB_OUTPUT, "shards=" + JSON.stringify(shards) + "\n");
    appendFileSync(env.GITHUB_STEP_SUMMARY,
      "Procjena drugih aktivnih poslova prije app testova: " + (others === "busy" ? "barem pet drugih CI prolaza" : others ?? "nepoznato") +
      ". Puna matrica ima " + shards.length + " grupa kad je app potreban.\n");
    return;
  }
  let paths = [];
  if (base && /^[a-f0-9]{40}$/.test(base)) {
    try {
      paths = git("diff", "--no-renames", "--name-only", "-z", base, ...(ci ? ["HEAD"] : []), "--");
      if (!ci) paths.push(...git("ls-files", "-o", "--exclude-standard", "-z"));
    } catch { paths = []; }
  }
  const files = ci ? git("ls-files", "-z", "packages/app/e2e", "packages/app/tests/mobile")
    .filter(f => f.endsWith(".spec.ts") && !f.includes("/reference-report/")).map(f => f.slice(13)) : listFiles();
  const { groups, selected } = impact(paths, files, JSON.parse(readFileSync(TIMINGS, "utf8")));
  if (!ci) {
    if (!selected.length) throw new Error("Empty Playwright list");
    process.stdout.write(selected.join("\n") + "\n");
    return;
  }
  if (!groups.includes("full")) appendFileSync(env.GITHUB_OUTPUT, "preview=" + JSON.stringify(selected) + "\n");
  appendFileSync(env.GITHUB_STEP_SUMMARY,
    "### Procjena opsega app testova\n\n" + groups.join(", ") + " · " + selected.length + "/" + files.length +
    " datoteka. Procjena ne isključuje testove.\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv[2]);
