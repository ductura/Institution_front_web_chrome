#!/usr/bin/env node
// WEB-CI-BRZINA (3): a pull request does not run a job again that already
// succeeded on exactly the same tree. The merge train (vlak/*) is a pull
// request whose merge commit usually has the tree that the last run of its
// one pull request already tested, so it ran every job a second time for the
// same code (web#1959 and its train web#1995: ~11 min twice, same tree
// 3a97b985). The checks themselves do not change; only a repeat is skipped.
//
// How a run proves what it tested: the job `changes` of every pull request
// run uploads a marker artifact `stablo-<tree>` with the two parents of its
// merge commit (base, head), the tree, and its own outputs. A later pull
// request run with the same tree looks the markers up and trusts one only if
//   - the run that made it is another run of .github/workflows/ci.yml, on a
//     pull_request from this repository (no fork, no other workflow);
//   - the marker's head is that run's head commit, as GitHub reports it;
//   - `git merge-tree` of the marker's base and head gives this very tree.
// So a workflow that lies in its marker must come from that head, and the
// head is then part of this tree: the lie is in the code under review here.
// A job group (test, ui, app, sistem) counts as green only when it ran in
// that run and the newest attempt of every one of its jobs (all shards)
// succeeded (a partial re-run lists only what it re-ran, so all attempts are read);
// ui with the src/client checks only when they ran there too. Such a group
// gets "false" from `changes`, which ci-ok accepts as "not needed" exactly
// like a path the change does not touch. A push, a schedule and a run by
// hand never skip anything (a push tests other browsers and server tips).
// Every error (API, fetch, a marker that cannot be read) runs the jobs: the
// safe side. A re-run of the same run never skips (its own marker is ignored).
//
// Usage (job `changes`, after the path rules):
//   PATHS='<steps.paths.outputs as JSON>' EVENT=pull_request REPO=o/r RUN_ID=1 \
//   GH_TOKEN=… MARKER=<file> node scripts/ci/vec-zeleno.mjs | tee -a "$GITHUB_OUTPUT"
// stdout holds only the outputs (key=value); everything else goes to stderr.
import { execFileSync } from "node:child_process";
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const WORKFLOW = ".github/workflows/ci.yml";
export const GROUPS = ["test", "ui", "app", "sistem"];
export const KEYS = ["test", "client", "ui", "app", "app-build", "baselines", "sistem", "build"];
export const MARKER_FILE = "stablo.json";
export const markerName = (tree) => `stablo-${tree}`;
const SHA = /^[0-9a-f]{40}$/;

/** The jobs of a group: "app" holds "app (1/6)" ..., "sistem" holds "sistem / sistem"; "ui-baselines" is not "ui". */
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
  return mine.length > 0 && mine.every((j) => j.conclusion === "success");
}

/** Why the marker of `run` does not prove that it tested `tree` ("" when it does). */
export function distrust(run, marker, { repo, runId, tree, mergeTree }) {
  if (String(run?.id) === String(runId)) return "this run";
  if (run?.path !== WORKFLOW) return `workflow ${run?.path}`;
  if (run.event !== "pull_request") return `event ${run.event}`;
  if (run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) return "another repository";
  if (!SHA.test(tree) || marker?.tree !== tree) return "marker names another tree";
  if (!SHA.test(marker.base ?? "") || !SHA.test(marker.head ?? "") || marker.head !== run.head_sha) return "marker head is not the run's head";
  if (mergeTree(marker.base, marker.head) !== tree) return "base and head merge to another tree";
  return "";
}

/**
 * The outputs of `changes`: the path outputs, with every group that a trusted
 * run (`verified`: [{ run, marker, jobs }]) already passed on this tree off.
 */
export function decide(paths, verified) {
  const outputs = Object.fromEntries(KEYS.map((k) => [k, paths[k] === "true" ? "true" : "false"]));
  const notes = [];
  for (const group of GROUPS) {
    if (outputs[group] !== "true") continue;
    const from = verified.find(
      (v) => groupGreen(v.jobs, group) && (group !== "ui" || outputs.client !== "true" || v.marker.outputs?.client === "true"),
    );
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

/** The tree of merging `base` and `head`, fetched with their whole history (commits only); "" when it fails. */
export function gitMergeTree(base, head) {
  try {
    const shallow = git("rev-parse", "--is-shallow-repository") === "true";
    run("git", ["fetch", "--quiet", "--no-tags", "--filter=tree:0", ...(shallow ? ["--unshallow"] : []), "origin", base, head]);
    return git("merge-tree", "--write-tree", base, head).split("\n")[0];
  } catch {
    return "";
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
    marker: (id, name) => {
      const dir = mkdtempSync(join(tmpdir(), "stablo-"));
      try {
        run("gh", ["run", "download", String(id), "-R", repo, "-n", name, "-D", dir]);
        return JSON.parse(readFileSync(join(dir, MARKER_FILE), "utf8"));
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

/** Trusted runs with a marker of `tree`: [{ run, marker, jobs }]; `log` hears why one is not trusted. */
export function trustedRuns(tree, { github, repo, runId, mergeTree, log }) {
  const ids = [...new Set(github.markers(tree).filter((a) => !a.expired).map((a) => a.workflow_run?.id).filter(Boolean))];
  const out = [];
  for (const id of ids) {
    if (String(id) === String(runId)) continue;
    try {
      const r = github.run(id);
      const marker = github.marker(id, markerName(tree));
      const why = distrust(r, marker, { repo, runId, tree, mergeTree });
      if (why) log(`run ${id}: not trusted (${why})`);
      else out.push({ run: r, marker, jobs: github.jobs(id) });
    } catch (e) {
      log(`run ${id}: not read (${e.message.split("\n")[0]})`);
    }
  }
  return out;
}

function main(env) {
  const paths = JSON.parse(env.PATHS ?? "");
  let result = decide(paths, []);
  const tree = git("rev-parse", "HEAD^{tree}");
  if (env.EVENT === "pull_request") {
    try {
      const verified = trustedRuns(tree, {
        github: githubApi(env.REPO),
        repo: env.REPO,
        runId: env.RUN_ID,
        mergeTree: gitMergeTree,
        log: (m) => console.error(`vec-zeleno: ${m}`),
      });
      result = decide(paths, verified);
    } catch (e) {
      console.error(`::warning::vec-zeleno: no lookup, every job the paths need runs (${e.message.split("\n")[0]})`);
    }
    // The marker of this run: the merge commit's parents and what `changes` said.
    const [base, head] = [1, 2].map((n) => {
      try {
        return git("rev-parse", `HEAD^${n}`);
      } catch {
        return "";
      }
    });
    if (env.MARKER && SHA.test(base) && SHA.test(head)) {
      writeFileSync(env.MARKER, `${JSON.stringify({ tree, base, head, outputs: result.outputs })}\n`);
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
