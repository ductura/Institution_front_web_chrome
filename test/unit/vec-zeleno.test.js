// WEB-CI-BRZINA (3): a pull request (the merge train above all) does not run a
// job again that a trusted run already passed on the same tree
// (scripts/ci/vec-zeleno.mjs). Every doubt runs the job.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';
import { CLIENT_STEPS, KEYS, WORKFLOW, clientGreen, decide, distrust, gitMergeTree, gitOnMain, groupGreen, markerName, trustedRuns } from '../../scripts/ci/vec-zeleno.mjs';

const REPO = 'ductura/Institution_front_web_chrome';
const T = 'a'.repeat(40);
const B = 'b'.repeat(40);
const H = 'c'.repeat(40);
const SCRIPT = fileURLToPath(new URL('../../scripts/ci/vec-zeleno.mjs', import.meta.url));

const B2 = 'd'.repeat(40);
const OTHER = 'f'.repeat(40);
// The ui part `checks` with both src/client steps, as GitHub's jobs API lists them.
const clientSteps = (conclusion) => [{ name: 'Install', conclusion: 'success' }, ...CLIENT_STEPS.map((n) => ({ name: `${n} (x)`, conclusion }))];
const ALL_JOBS = [
  'changes', 'build', 'test', 'ui (checks)', 'ui (unit 1/2)', 'ui (axe)', 'app (1/6)', 'app (6/6)', 'sistem / sistem', 'ci-ok',
].map((name) => ({ name, conclusion: 'success', ...(name === 'ui (checks)' ? { steps: clientSteps('success') } : {}) }));
const NO_CLIENT_JOBS = ALL_JOBS.map((j) => (j.name === 'ui (checks)' ? { ...j, steps: clientSteps('skipped') } : j));
// run.pull_requests as GitHub records it at the start of the run: base and head then.
const pr = (over = {}) => ({ number: 5, head: { sha: H, ref: 'x' }, base: { ref: 'main', sha: B, repo: { url: `https://api.github.com/repos/${REPO}` } }, ...over });
const goodRun = { id: 7, path: WORKFLOW, event: 'pull_request', head_sha: H, html_url: 'https://x/runs/7', repository: { full_name: REPO }, head_repository: { full_name: REPO }, pull_requests: [pr()] };
// Only base B (on main) and head H merge to this tree T.
const mergeTree = (base, head) => (base === B && head === H ? T : OTHER);
const ctx = { repo: REPO, runId: 99, tree: T, mergeTree, onMain: (sha) => sha === B || sha === B2 };
const paths = (on) => Object.fromEntries(KEYS.map((k) => [k, on.includes(k) ? 'true' : 'false']));
const ALL_ON = paths(['test', 'client', 'ui', 'app', 'app-build', 'sistem', 'build']);

test('a group is green only when it ran and every job of it succeeded', () => {
  assert.equal(groupGreen(ALL_JOBS, 'app'), true);
  assert.equal(groupGreen(ALL_JOBS, 'sistem'), true);
  const oneShard = ALL_JOBS.map((j) => (j.name === 'app (6/6)' ? { ...j, conclusion: 'failure' } : j));
  assert.equal(groupGreen(oneShard, 'app'), false);
  const skipped = ALL_JOBS.map((j) => (j.name === 'test' ? { ...j, conclusion: 'skipped' } : j));
  assert.equal(groupGreen(skipped, 'test'), false);
  assert.equal(groupGreen([{ name: 'ui-baselines (1/3)', conclusion: 'success' }], 'ui'), false, 'ui-baselines is not ui');
  assert.equal(groupGreen([], 'test'), false);
});

test('after a partial re-run every job counts by its newest attempt, also the ones not re-run', () => {
  const ui = (name, conclusion, run_attempt, id) => ({ name, conclusion, run_attempt, id });
  const first = [ui('ui (checks)', 'failure', 1, 1), ui('ui (axe)', 'failure', 1, 2), ui('ui (unit 1/2)', 'success', 1, 3)];
  // Only ui (axe) was re-run: attempt 2 lists it alone, ui (checks) is still red.
  assert.equal(groupGreen([...first, ui('ui (axe)', 'success', 2, 4)], 'ui'), false);
  assert.equal(groupGreen([...first, ui('ui (axe)', 'success', 2, 4), ui('ui (checks)', 'success', 3, 5)], 'ui'), true);
  assert.equal(groupGreen([ui('ui (checks)', 'success', 1, 1), ui('ui (checks)', 'failure', 2, 2)], 'ui'), false, 'a newer red attempt wins');
});

test('a trusted run on the same tree turns every green group off, build too', () => {
  const { outputs, notes } = decide(ALL_ON, [{ run: goodRun, jobs: ALL_JOBS }]);
  for (const k of ['test', 'ui', 'app', 'app-build', 'sistem', 'build']) assert.equal(outputs[k], 'false', k);
  assert.equal(outputs.client, 'true', 'client only steers steps inside ui');
  assert.equal(notes.length, 4);
  assert.match(notes.join('\n'), /sistem: already green on this tree in https:\/\/x\/runs\/7/);
});

test('without a trusted run the path outputs stay exactly as they are', () => {
  assert.deepEqual(decide(ALL_ON, []).outputs, ALL_ON);
  const docs = paths([]);
  assert.deepEqual(decide(docs, [{ run: goodRun, jobs: ALL_JOBS }]).outputs, docs, 'never turns a job on or off beyond the paths');
});

test('only the green groups go off: a red sistem runs again and keeps the build', () => {
  const jobs = ALL_JOBS.map((j) => (j.name === 'sistem / sistem' ? { ...j, conclusion: 'failure' } : j));
  const { outputs } = decide(ALL_ON, [{ run: goodRun, jobs }]);
  assert.equal(outputs.sistem, 'true');
  assert.equal(outputs.build, 'true');
  assert.equal(outputs.app, 'false');
});

test('ui stays on when the src/client checks are needed but GitHub does not report both of them green there', () => {
  assert.equal(clientGreen(ALL_JOBS), true);
  assert.equal(clientGreen(NO_CLIENT_JOBS), false);
  const oneStep = ALL_JOBS.map((j) => (j.name === 'ui (checks)' ? { ...j, steps: j.steps.slice(0, 2) } : j));
  assert.equal(clientGreen(oneStep), false, 'one of the two src/client steps is not enough');
  assert.equal(clientGreen(ALL_JOBS.map(({ steps, ...j }) => j)), false, 'no steps listed, no proof');
  assert.equal(decide(ALL_ON, [{ run: goodRun, jobs: NO_CLIENT_JOBS }]).outputs.ui, 'true');
  assert.equal(decide({ ...ALL_ON, client: 'false' }, [{ run: goodRun, jobs: NO_CLIENT_JOBS }]).outputs.ui, 'false');
  assert.equal(decide(ALL_ON, [{ run: goodRun, jobs: ALL_JOBS }]).outputs.ui, 'false');
});

test('a merge train never skips the system pass, also when it is green on the same tree; the rest it skips', () => {
  const { outputs, notes } = decide(ALL_ON, [{ run: goodRun, jobs: ALL_JOBS }], { train: true });
  assert.equal(outputs.sistem, 'true');
  assert.equal(outputs.build, 'true', 'sistem needs the build');
  for (const k of ['test', 'ui', 'app', 'app-build']) assert.equal(outputs[k], 'false', k);
  assert.doesNotMatch(notes.join('\n'), /sistem/);
  assert.equal(decide(paths(['test']), [], { train: true }).outputs.sistem, 'false', 'the train flag never turns a job on');
});

test('a run is trusted only from GitHub\'s record: another ci.yml pull request run of this repository whose base on main and head merge to this tree', () => {
  assert.equal(distrust(goodRun, ctx), '');
  const prs = (...list) => ({ ...goodRun, pull_requests: list });
  const cases = [
    ['this run', { ...goodRun, id: 99 }, ctx],
    ['workflow', { ...goodRun, path: '.github/workflows/other.yml' }, ctx],
    ['event push', { ...goodRun, event: 'push' }, ctx],
    ['fork', { ...goodRun, head_repository: { full_name: 'someone/fork' } }, ctx],
    ['no head', { ...goodRun, head_sha: 'main' }, ctx],
    ['no pull request listed', prs(), ctx],
    ['pull_requests missing', { ...goodRun, pull_requests: undefined }, ctx],
    ['pull request with another head', prs(pr({ head: { sha: 'e'.repeat(40) } })), ctx],
    ['pull request into another branch', prs(pr({ base: { ...pr().base, ref: 'vlak/x' } })), ctx],
    ['pull request of another repository', prs(pr({ base: { ...pr().base, repo: { url: 'https://api.github.com/repos/someone/fork' } } })), ctx],
    ['base is not a sha', prs(pr({ base: { ...pr().base, sha: 'main' } })), ctx],
    ['base is not on main', goodRun, { ...ctx, onMain: () => false }],
    ['merge gives another tree', goodRun, { ...ctx, tree: B2 }],
    ['merge failed', goodRun, { ...ctx, mergeTree: () => '' }],
    ['no tree here', goodRun, { ...ctx, tree: '' }],
  ];
  for (const [name, run, c] of cases) assert.notEqual(distrust(run, c), '', name);
});

test('a base the run did not have cannot vouch for it: only the base GitHub recorded for the run counts', () => {
  // Attack (ductura/sigurnosni-nalazi#96): the run really merged B with its
  // head (another tree), and some other commit B2 of main would merge with
  // the same head to this tree. A marker naming B2 must not make it trusted.
  const lying = (base) => (base === B2 ? T : OTHER);
  assert.notEqual(distrust(goodRun, { ...ctx, mergeTree: lying }), '');
  // Two pull requests listed with the same head but different bases: the run
  // tested one merge only, and which one is not on record, so neither counts.
  const both = { ...goodRun, pull_requests: [pr(), pr({ number: 6, base: { ...pr().base, sha: B2 } })] };
  assert.notEqual(distrust(both, { ...ctx, mergeTree: lying }), '');
  assert.notEqual(distrust(both, ctx), '');
  const same = { ...goodRun, pull_requests: [pr(), pr({ number: 6 })] };
  assert.equal(distrust(same, ctx), '', 'two pull requests with the same base and head are one merge');
});

test('the lookup skips this run, expired markers and unreadable runs, never reads a marker, and says why a run is not trusted', () => {
  const said = [];
  const artifact = (id, expired = false) => ({ name: markerName(T), expired, workflow_run: { id } });
  const github = {
    markers: (tree) => (tree === T ? [artifact(7), artifact(7), artifact(8, true), artifact(9), artifact(10), artifact(99)] : []),
    run: (id) => {
      if (id === 10) throw new Error('gone');
      return { ...goodRun, id, ...(id === 9 ? { event: 'push' } : {}) };
    },
    jobs: () => ALL_JOBS,
    // No marker download: what is inside a marker plays no part.
  };
  const out = trustedRuns(T, { github, repo: REPO, runId: 99, mergeTree, onMain: ctx.onMain, log: (m) => said.push(m) });
  assert.deepEqual(out.map((v) => v.run.id), [7]);
  assert.deepEqual(said, ['run 9: not trusted (event push)', 'run 10: not read (gone)']);
});

test('git merge-tree of base and head is the tree of their merge commit, from a shallow clone', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vec-zeleno-'));
  const cwd = process.cwd();
  try {
    const sh = (where, ...a) => {
      const r = spawnSync('git', a, { cwd: where, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.trim();
    };
    const origin = join(dir, 'origin');
    mkdirSync(origin);
    sh(origin, 'init', '-q', '-b', 'main');
    sh(origin, 'config', 'uploadpack.allowFilter', 'true');
    sh(origin, 'config', 'uploadpack.allowAnySHA1InWant', 'true');
    const commit = (file, text, msg) => {
      writeFileSync(join(origin, file), text);
      sh(origin, 'add', file);
      sh(origin, '-c', 'user.name=a', '-c', 'user.email=a@example.invalid', 'commit', '-q', '-m', msg);
      return sh(origin, 'rev-parse', 'HEAD');
    };
    commit('a.txt', 'a\n', 'root');
    sh(origin, 'checkout', '-q', '-b', 'pr');
    const head = commit('b.txt', 'b\n', 'pr');
    sh(origin, 'checkout', '-q', 'main');
    const base = commit('c.txt', 'c\n', 'base moved');
    sh(origin, '-c', 'user.name=a', '-c', 'user.email=a@example.invalid', 'merge', '-q', '--no-ff', '-m', 'merge', head);
    const tree = sh(origin, 'rev-parse', 'HEAD^{tree}');
    sh(origin, 'checkout', '-q', '-b', 'side', base);
    const side = commit('d.txt', 'd\n', 'never on main');
    sh(origin, 'checkout', '-q', 'main');
    const work = join(dir, 'work');
    sh(dir, 'clone', '-q', '--depth=1', `file://${origin}`, 'work');
    process.chdir(work);
    assert.equal(gitMergeTree(base, head), tree);
    assert.equal(gitMergeTree(base, base), sh(origin, 'rev-parse', `${base}^{tree}`), 'another pair gives another tree');
    assert.equal(gitMergeTree(base, '0'.repeat(40)), '', 'a missing commit is no tree');
    assert.equal(gitOnMain(base), true, 'a commit of main');
    assert.equal(gitOnMain(head), true, 'a commit merged into main');
    assert.equal(gitOnMain(side), false, 'a commit only on another branch');
    assert.equal(gitOnMain('0'.repeat(40)), false, 'a missing commit');
    assert.equal(gitOnMain('main'), false, 'not a sha');
  } finally {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
});

// The script as `changes` runs it, in a throwaway repository: a push keeps the
// paths, and a pull request whose lookup fails (gh fails) keeps them too.
function runScript(event) {
  const dir = mkdtempSync(join(tmpdir(), 'vec-zeleno-run-'));
  try {
    const sh = (...a) => spawnSync('git', a, { cwd: dir, encoding: 'utf8' });
    sh('init', '-q');
    writeFileSync(join(dir, 'x'), 'x');
    sh('add', 'x');
    sh('-c', 'user.name=a', '-c', 'user.email=a@example.invalid', 'commit', '-q', '-m', 'x');
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'gh'), '#!/bin/sh\necho "gh: no token" >&2\nexit 1\n');
    chmodSync(join(bin, 'gh'), 0o755);
    const r = spawnSync(process.execPath, [SCRIPT], {
      cwd: dir,
      encoding: 'utf8',
      env: { PATH: `${bin}:${process.env.PATH}`, EVENT: event, REPO, RUN_ID: '1', PATHS: JSON.stringify(ALL_ON), MARKER: join(dir, 'm.json') },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    // stdout is what the step appends to GITHUB_OUTPUT: key=value lines only.
    return Object.fromEntries(r.stdout.trim().split('\n').map((l) => l.split('=')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
for (const event of ['push', 'pull_request']) {
  test(`the script keeps the path outputs when nothing is proven green (${event})`, () => {
    const o = runScript(event);
    for (const k of KEYS) assert.equal(o[k], ALL_ON[k], k);
    assert.match(o.tree, /^[0-9a-f]{40}$/);
  });
}

// The wiring in ci.yml: the jobs read the outputs of this step, which reads
// the path step, and every pull request run leaves its marker.
const ci = parseDocument(readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')).toJS();
const changes = ci.jobs.changes;
const green = changes.steps.find((s) => s.id === 'green');

test('changes takes its outputs from the already-green step, which reads the path step', () => {
  assert.ok(green, 'changes has a step with id green');
  assert.match(green.run, /node scripts\/ci\/vec-zeleno\.mjs \| tee -a "\$GITHUB_OUTPUT"/);
  assert.equal(green.env.PATHS, '${{ toJSON(steps.paths.outputs) }}');
  assert.equal(green.env.EVENT, '${{ github.event_name }}');
  assert.equal(green.env.HEAD_REF, '${{ github.head_ref }}', 'a merge train is told by its branch');
  assert.equal(green.env.GH_TOKEN, '${{ github.token }}');
  assert.equal(green.if, undefined, 'it runs on every event');
  assert.equal(green['continue-on-error'], undefined, 'a failure fails changes and with it ci-ok');
  const at = (id) => changes.steps.findIndex((s) => s.id === id);
  assert.ok(at('paths') < at('green'));
  for (const k of KEYS) assert.equal(changes.outputs[k], `\${{ steps.green.outputs.${k} }}`, k);
  assert.deepEqual(changes.permissions, { contents: 'read', actions: 'read' });
});

test('every pull request run uploads its marker under the name of its tree', () => {
  const up = changes.steps.find((s) => String(s.uses).startsWith('actions/upload-artifact@'));
  assert.ok(up, 'changes uploads the marker');
  assert.equal(up.if, "${{ github.event_name == 'pull_request' }}");
  assert.equal(up.with.name, 'stablo-${{ steps.green.outputs.tree }}');
  assert.equal(up.with.path, green.env.MARKER);
  assert.equal(up.with['if-no-files-found'], 'warn', 'a missing marker only costs a later skip, never this run');
});
