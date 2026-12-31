#!/usr/bin/env node
// WEB-CI-BRZINA (3): a pull request does not run a job again that already
// succeeded on exactly the same tree. The merge train (vlak/*) is a pull
// request whose merge commit usually has the tree that the last run of its
// one pull request already tested, so it ran every job a second time for the
// same code (web#1959 and its train web#1995: ~11 min twice, same tree
// 3a97b985). The checks themselves do not change; only a repeat is skipped.
//
// How a run is found: the job `changes` of every pull request run uploads an
// artifact named `stablo-<tree>`. The name is only an index; nothing inside
// the artifact is believed (any job of that run could have written it).
// What the run tested comes from GitHub's own record of the run, never from
// the marker or from the run's jobs. ci.yml calls sistem.yml as a local
// reusable workflow, so GitHub records in run.referenced_workflows the commit
// it loaded the workflow from: the merge commit refs/pull/<n>/merge the run
// started on (also when the job sistem is then skipped). A later pull request
// run with the same tree trusts a run only if
//   - it is another run of .github/workflows/ci.yml, on a pull_request from
//     this repository (no fork, no other workflow);
//   - GitHub recorded exactly one merge commit for it: sistem.yml of this
//     repository loaded from refs/pull/<n>/merge, n a pull request of this
//     repository into main that GitHub lists for the run;
//   - that merge commit's second parent is the run's head (run.head_sha), its
//     first parent is a commit of main, and its tree is this very tree.
// The run's workflow and every script it ran are then the ones in this tree:
// a lie in that run is in the code under review here. No base or head that a
// marker names plays a part (ductura/sigurnosni-nalazi#96).
// A job group (test, ui, preglednik, app, sistem) counts as green only when it ran in
// that run and the newest attempt of every one of its jobs (all shards)
// succeeded (a partial re-run lists only what it re-ran, so all attempts are read);
// ui with the src/client checks only when GitHub reports both src/client
// steps of ui succeeded there too. Such a group gets "false" from `changes`,
// which ci-ok accepts as "not needed" exactly like a path the change does not
// touch. The system pass is never skipped on a merge train (vlak/*, the gate
// into main, WEB-CI-BRZINA (2)); a pull request skips it when a run on the
// same tree (the train's, or its own earlier one) already passed it. A push,
// a schedule and a run by hand never skip anything (a push tests other
// browsers and server tips). Every error (API, fetch, a run that cannot be
// read) runs the jobs: the safe side. A re-run of the same run never skips.
//
// Usage (job `changes`, after the path rules):
//   PATHS='<steps.paths.outputs as JSON>' EVENT=pull_request REPO=o/r RUN_ID=1 \
//   HEAD_REF=<branch> GH_TOKEN=… MARKER=<file> node scripts/ci/vec-zeleno.mjs | tee -a "$GITHUB_OUTPUT"
// stdout holds only the outputs (key=value); everything else goes to stderr.
import { execFileSync } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const WORKFLOW = ".github/workflows/ci.yml";
export const GROUPS = ["test", "ui", "preglednik", "app", "sistem"];
// contract-drift is a key but never a group: it also reads the server's main, so a green run on this tree proves nothing about now.
export const KEYS = ["test", "client", "ui", "preglednik", "app", "app-build", "baselines", "sistem", "build", "contract-drift"];
export const BASE_BRANCH = "main";
/** The two steps of the ui part `checks` that hold the src/client checks (ci.yml). */
export const CLIENT_STEPS = ["Typecheck of src/client", "Tests of src/client"];
export const markerName = (tree) => `stablo-${tree}`;
const SHA = /^[0-9a-f]{40}$/;

/** The jobs of a group: "app" holds "app (1/6)" ..., "sistem" holds "sistem / sistem (1/4)" ...; "ui-baselines" is not "ui". */
export function jobsOfGroup(jobs, group) {
  return jobs.filter((j) => j.name === group || j.name.startsWith(`${group} (`) || j.name.startsWith(`${group} / `));
}

/** Each job of every attempt of a run, once: its newest attempt (a partial re-run lists only what it re-ran). */
export function newestAttempts(jobs) {
  const newest = new Map();
  for (const j of jobs) {
    const had = newest.get(j.name);
    if (!had || (j.run_attempt ?? 1) > (had.run_attempt ?? 1) || ((j.run_attempt ?? 1) === (had.run_attempt ?? 1) && j.id > had.id)) newest.set(j.name, j);
  }
  return [...newest.values()];
}

/** A group is green in a run when it ran there and the newest attempt of every one of its jobs succeeded. */
export function groupGreen(jobs, group) {
  const mine = jobsOfGroup(newestAttempts(jobs), group);
  // A cancelled matrix or a partial API response must never certify a subset.
  const names = new Set(mine.map(j => j.name));
  if (group === "test") {
    if (names.size !== 4 || ![1, 2, 3, 4].every(i => names.has(`test (${i}/4)`))) return false;
    const integrity = newestAttempts(jobs).find(j => j.name === "integrity");
    if (integrity?.conclusion !== "success" || !integrity.steps?.some(
      step => step.name === "Testovi pomoćnih funkcija" && step.conclusion === "success"
    )) return false;
  }
  if (group === "ui" && !["ui (checks)", "ui (unit 1/3)", "ui (unit 2/3)", "ui (unit 3/3)"].every(n => names.has(n))) return false;
  if (group === "sistem" && (names.size !== 4 ||
      ![1, 2, 3, 4].every(i => names.has(`sistem / sistem (${i}/4)`)))) return false;
  if (group === "app") {
    if (![20, 24, 28, 32, 36].includes(names.size)) return false;
    for (let i = 1; i <= names.size; i++) if (!names.has(`app (${i}/${names.size})`)) return false;
  }
  return mine.length > 0 && mine.every((j) => j.conclusion === "success");
}

/** The src/client checks ran and succeeded in a run: both steps, in the newest attempt of a ui job, as GitHub reports them. */
export function clientGreen(jobs) {
  return jobsOfGroup(newestAttempts(jobs), "ui").some((j) =>
    CLIENT_STEPS.every((name) => (j.steps ?? []).some((st) => String(st.name).startsWith(name) && st.conclusion === "success")),
  );
}

/** The reusable workflow whose recorded commit is the merge commit a ci.yml run started on. */
export const REFERENCED = ".github/workflows/sistem.yml";

/**
 * Why GitHub's record of `run` does not prove that it tested `tree` ("" when
 * it does). Only the API's run is read: its head, the pull requests it lists
 * and the merge commit it loaded sistem.yml from. `commit(sha)` gives that
 * commit's { tree, parents } (null when it cannot be read), `onMain(sha)`
 * whether a commit is on main.
 */
export function distrust(run, { repo, runId, tree, commit, onMain }) {
  if (String(run?.id) === String(runId)) return "this run";
  if (run?.path !== WORKFLOW) return `workflow ${run?.path}`;
  if (run.event !== "pull_request") return `event ${run.event}`;
  if (run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) return "another repository";
  if (!SHA.test(tree ?? "")) return "no tree";
  const head = run.head_sha ?? "";
  if (!SHA.test(head)) return "no head";
  const ours = (r) => String(r?.repo?.url ?? "").endsWith(`/repos/${repo}`);
  const numbers = (Array.isArray(run.pull_requests) ? run.pull_requests : [])
    .filter((pr) => Number.isInteger(pr?.number) && pr.base?.ref === BASE_BRANCH && ours(pr.base) && ours(pr.head))
    .map((pr) => pr.number);
  if (!numbers.length) return `no pull request into ${BASE_BRANCH} of this repository`;
  const merges = [
    ...new Set(
      (Array.isArray(run.referenced_workflows) ? run.referenced_workflows : [])
        .filter((w) => SHA.test(w?.sha ?? "") && w.path === `${repo}/${REFERENCED}@${w.sha}` && numbers.some((n) => w.ref === `refs/pull/${n}/merge`))
        .map((w) => w.sha),
    ),
  ];
  // None or several recorded merge commits: which one the run tested is not on record.
  if (merges.length !== 1) return `${merges.length} recorded merge commits`;
  const c = commit(merges[0]);
  if (!c || !Array.isArray(c.parents)) return "merge commit not read";
  if (c.parents.length !== 2 || c.parents[1] !== head) return "merge commit is not of the run's head";
  if (!onMain(c.parents[0])) return `merge base side is not on ${BASE_BRANCH}`;
  if (c.tree !== tree) return "merge commit has another tree";
  return "";
}

/**
 * The outputs of `changes`: the path outputs, with every group that a trusted
 * run (`verified`: [{ run, jobs }]) already passed on this tree off; on a
 * merge train (`train`) the system pass always stays as the paths say.
 */
export function decide(paths, verified, { train = false } = {}) {
  const outputs = Object.fromEntries(KEYS.map((k) => [k, paths[k] === "true" ? "true" : "false"]));
  const notes = [];
  for (const group of GROUPS) {
    if (outputs[group] !== "true") continue;
    if (group === "sistem" && train) continue;
    const from = verified.find((v) => groupGreen(v.jobs, group) && (group !== "ui" || outputs.client !== "true" || clientGreen(v.jobs)));
    if (!from) continue;
    outputs[group] = "false";
    notes.push(`${group}: already green on this tree in ${from.run.html_url ?? `run ${from.run.id}`}`);
  }
  outputs["app-build"] = outputs.app;
  outputs.build = outputs.app === "true" || outputs.sistem === "true" ? "true" : "false";
  return { outputs, notes };
}

const run = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
const git = (...args) => run("git", args).trim();

/** Fetches commits (whole history, no trees up front) from origin; a shallow clone is deepened once. */
function gitFetch(...refspecs) {
  const shallow = git("rev-parse", "--is-shallow-repository") === "true";
  run("git", ["fetch", "--quiet", "--no-tags", "--filter=tree:0", ...(shallow ? ["--unshallow"] : []), "origin", ...refspecs]);
}

/** The tree and parents of commit `sha`, fetched from origin (commit objects only); null when it fails. */
export function gitCommit(sha) {
  try {
    if (!SHA.test(sha)) return null;
    gitFetch(sha);
    const [tree, ...parents] = git("log", "-1", "--format=%T %P", sha).split(" ");
    return SHA.test(tree) && parents.every((p) => SHA.test(p)) ? { tree, parents } : null;
  } catch {
    return null;
  }
}

/** Whether `sha` is a commit of origin's main (an ancestor of its tip, fetched once); false when it cannot tell. */
const MAIN_REF = "refs/vec-zeleno/main";
let mainFetched = false;
export function gitOnMain(sha) {
  try {
    if (!SHA.test(sha)) return false;
    if (!mainFetched) {
      gitFetch(`+refs/heads/${BASE_BRANCH}:${MAIN_REF}`);
      mainFetched = true;
    }
    gitFetch(sha);
    execFileSync("git", ["merge-base", "--is-ancestor", sha, MAIN_REF], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

/** The GitHub side, through gh (GH_TOKEN of the job, actions: read). */
export function githubApi(repo) {
  const api = (path) => JSON.parse(run("gh", ["api", path]));
  return {
    markers: (tree) => api(`repos/${repo}/actions/artifacts?name=${markerName(tree)}&per_page=100`).artifacts ?? [],
    run: (id) => api(`repos/${repo}/actions/runs/${id}`),
    // Every attempt (filter=all), page by page: groupGreen keeps the newest attempt of each job.
    jobs: (id) => {
      const all = [];
      for (let page = 1; page <= 10; page++) {
        const r = api(`repos/${repo}/actions/runs/${id}/jobs?filter=all&per_page=100&page=${page}`);
        all.push(...(r.jobs ?? []));
        if (all.length >= (r.total_count ?? 0) || !(r.jobs ?? []).length) return all;
      }
      throw new Error("too many jobs");
    },
  };
}

/** Trusted runs with a marker of `tree`: [{ run, jobs }]; `log` hears why one is not trusted. */
export function trustedRuns(tree, { github, repo, runId, commit, onMain, log }) {
  const ids = [...new Set(github.markers(tree).filter((a) => !a.expired).map((a) => a.workflow_run?.id).filter(Boolean))];
  const out = [];
  for (const id of ids) {
    if (String(id) === String(runId)) continue;
    try {
      const r = github.run(id);
      const why = distrust(r, { repo, runId, tree, commit, onMain });
      if (why) log(`run ${id}: not trusted (${why})`);
      else out.push({ run: r, jobs: github.jobs(id) });
    } catch (e) {
      log(`run ${id}: not read (${e.message.split("\n")[0]})`);
    }
  }
  return out;
}

function main(env) {
  const paths = JSON.parse(env.PATHS ?? "");
  const train = /^(vlak\/|claude\/arh-vlak-)/.test(env.HEAD_REF ?? "");
  let result = decide(paths, [], { train });
  const tree = git("rev-parse", "HEAD^{tree}");
  if (env.EVENT === "pull_request") {
    try {
      const verified = trustedRuns(tree, {
        github: githubApi(env.REPO),
        repo: env.REPO,
        runId: env.RUN_ID,
        commit: gitCommit,
        onMain: gitOnMain,
        log: (m) => console.error(`vec-zeleno: ${m}`),
      });
      result = decide(paths, verified, { train });
    } catch (e) {
      console.error(`::warning::vec-zeleno: no lookup, every job the paths need runs (${e.message.split("\n")[0]})`);
    }
    // The marker of this run: its name is the index a later run looks up; the
    // content (the merge commit, its parents and what `changes` said) is only
    // for people reading it, a later run believes none of it.
    const [base, head] = [1, 2].map((n) => {
      try {
        return git("rev-parse", `HEAD^${n}`);
      } catch {
        return "";
      }
    });
    if (env.MARKER && SHA.test(base) && SHA.test(head)) {
      writeFileSync(env.MARKER, `${JSON.stringify({ tree, merge: git("rev-parse", "HEAD"), base, head, outputs: result.outputs })}\n`);
    }
  }
  for (const n of result.notes) console.error(`vec-zeleno: ${n}`);
  if (env.GITHUB_STEP_SUMMARY && result.notes.length) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### Već zeleno na istom stablu ${tree}\n\n${result.notes.map((n) => `- ${n}`).join("\n")}\n`);
  }
  process.stdout.write(`${[...KEYS.map((k) => `${k}=${result.outputs[k]}`), `tree=${tree}`].join("\n")}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main(process.env);
}
