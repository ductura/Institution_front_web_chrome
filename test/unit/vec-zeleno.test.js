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
import { KEYS, WORKFLOW, decide, distrust, gitMergeTree, groupGreen, markerName, trustedRuns } from '../../scripts/ci/vec-zeleno.mjs';

const REPO = 'ductura/Institution_front_web_chrome';
const T = 'a'.repeat(40);
const B = 'b'.repeat(40);
const H = 'c'.repeat(40);
const SCRIPT = fileURLToPath(new URL('../../scripts/ci/vec-zeleno.mjs', import.meta.url));

const ALL_JOBS = [
  'changes', 'build', 'test', 'ui (checks)', 'ui (unit 1/2)', 'ui (axe)', 'app (1/6)', 'app (6/6)', 'sistem / sistem', 'ci-ok',
].map((name) => ({ name, conclusion: 'success' }));
const goodRun = { id: 7, path: WORKFLOW, event: 'pull_request', head_sha: H, html_url: 'https://x/runs/7', repository: { full_name: REPO }, head_repository: { full_name: REPO } };
const goodMarker = { tree: T, base: B, head: H, outputs: { client: 'true' } };
const ctx = { repo: REPO, runId: 99, tree: T, mergeTree: () => T };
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
  const { outputs, notes } = decide(ALL_ON, [{ run: goodRun, marker: goodMarker, jobs: ALL_JOBS }]);
  for (const k of ['test', 'ui', 'app', 'app-build', 'sistem', 'build']) assert.equal(outputs[k], 'false', k);
  assert.equal(outputs.client, 'true', 'client only steers steps inside ui');
  assert.equal(notes.length, 4);
  assert.match(notes.join('\n'), /sistem: already green on this tree in https:\/\/x\/runs\/7/);
});

test('without a trusted run the path outputs stay exactly as they are', () => {
  assert.deepEqual(decide(ALL_ON, []).outputs, ALL_ON);
  const docs = paths([]);
  assert.deepEqual(decide(docs, [{ run: goodRun, marker: goodMarker, jobs: ALL_JOBS }]).outputs, docs, 'never turns a job on or off beyond the paths');
});

test('only the green groups go off: a red sistem runs again and keeps the build', () => {
  const jobs = ALL_JOBS.map((j) => (j.name === 'sistem / sistem' ? { ...j, conclusion: 'failure' } : j));
  const { outputs } = decide(ALL_ON, [{ run: goodRun, marker: goodMarker, jobs }]);
  assert.equal(outputs.sistem, 'true');
  assert.equal(outputs.build, 'true');
  assert.equal(outputs.app, 'false');
});

test('ui stays on when the src/client checks are needed but did not run there', () => {
  const marker = { ...goodMarker, outputs: { client: 'false' } };
  assert.equal(decide(ALL_ON, [{ run: goodRun, marker, jobs: ALL_JOBS }]).outputs.ui, 'true');
  assert.equal(decide({ ...ALL_ON, client: 'false' }, [{ run: goodRun, marker, jobs: ALL_JOBS }]).outputs.ui, 'false');
});

test('a marker is trusted only from another ci.yml pull request run of this repository whose head merges to this tree', () => {
  assert.equal(distrust(goodRun, goodMarker, ctx), '');
  const cases = [
    ['this run', { ...goodRun, id: 99 }, goodMarker, ctx],
    ['workflow', { ...goodRun, path: '.github/workflows/other.yml' }, goodMarker, ctx],
    ['event push', { ...goodRun, event: 'push' }, goodMarker, ctx],
    ['fork', { ...goodRun, head_repository: { full_name: 'someone/fork' } }, goodMarker, ctx],
    ['another tree', goodRun, { ...goodMarker, tree: 'd'.repeat(40) }, ctx],
    ['head is not the run head', goodRun, { ...goodMarker, head: 'e'.repeat(40) }, ctx],
    ['base is not a sha', goodRun, { ...goodMarker, base: 'main' }, ctx],
    ['no marker', goodRun, null, ctx],
    ['merge gives another tree', goodRun, goodMarker, { ...ctx, mergeTree: () => 'f'.repeat(40) }],
    ['merge failed', goodRun, goodMarker, { ...ctx, mergeTree: () => '' }],
  ];
  for (const [name, run, marker, c] of cases) assert.notEqual(distrust(run, marker, c), '', name);
});

test('the lookup skips this run, expired and unreadable markers, and says why a run is not trusted', () => {
  const said = [];
  const artifact = (id, expired = false) => ({ name: markerName(T), expired, workflow_run: { id } });
  const github = {
    markers: (tree) => (tree === T ? [artifact(7), artifact(7), artifact(8, true), artifact(9), artifact(10), artifact(99)] : []),
    run: (id) => ({ ...goodRun, id, ...(id === 9 ? { event: 'push' } : {}) }),
    marker: (id) => {
      if (id === 10) throw new Error('gone');
      return goodMarker;
    },
    jobs: () => ALL_JOBS,
  };
  const out = trustedRuns(T, { github, repo: REPO, runId: 99, mergeTree: () => T, log: (m) => said.push(m) });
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
    const work = join(dir, 'work');
    sh(dir, 'clone', '-q', '--depth=1', `file://${origin}`, 'work');
    process.chdir(work);
    assert.equal(gitMergeTree(base, head), tree);
    assert.equal(gitMergeTree(base, base), sh(origin, 'rev-parse', `${base}^{tree}`), 'another pair gives another tree');
    assert.equal(gitMergeTree(base, '0'.repeat(40)), '', 'a missing commit is no tree');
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
