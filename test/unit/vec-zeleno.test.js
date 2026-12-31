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
import { CLIENT_STEPS, KEYS, REFERENCED, WORKFLOW, clientGreen, decide, distrust, gitCommit, gitOnMain, groupGreen, markerName, trustedRuns } from '../../scripts/ci/vec-zeleno.mjs';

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
  'changes', 'build', 'integrity', ...[1, 2, 3, 4].map(i => `test (${i}/4)`), 'ui (checks)', 'ui (unit 1/3)', 'ui (unit 2/3)', 'ui (unit 3/3)', 'preglednik (behaviour 1/3)', 'preglednik (axe)', ...Array.from({ length: 24 }, (_, i) => 'app (' + (i + 1) + '/24)'), ...[1, 2, 3, 4].map(i => `sistem / sistem (${i}/4)`), 'ci-ok',
].map((name) => ({ name, conclusion: 'success', ...(name === 'integrity' ? { steps: [{ name: 'Testovi pomoćnih funkcija', conclusion: 'success' }] } : {}), ...(name === 'ui (checks)' ? { steps: clientSteps('success') } : {}) }));
const NO_CLIENT_JOBS = ALL_JOBS.map((j) => (j.name === 'ui (checks)' ? { ...j, steps: clientSteps('skipped') } : j));
const M = '9'.repeat(40);
const M2 = '8'.repeat(40);
// run.pull_requests (the run's pull request, as it is now) and run.referenced_workflows
// (the merge commit GitHub loaded sistem.yml from when the run started), as the API gives them.
const api = `https://api.github.com/repos/${REPO}`;
const pr = (over = {}) => ({ number: 5, head: { sha: 'e'.repeat(40), ref: 'x', repo: { url: api } }, base: { ref: 'main', sha: B2, repo: { url: api } }, ...over });
const ref = (over = {}) => ({ path: `${REPO}/${REFERENCED}@${M}`, ref: 'refs/pull/5/merge', sha: M, ...over });
const goodRun = {
  id: 7, path: WORKFLOW, event: 'pull_request', head_sha: H, html_url: 'https://x/runs/7',
  repository: { full_name: REPO }, head_repository: { full_name: REPO }, pull_requests: [pr()], referenced_workflows: [ref()],
};
// The commits git knows: M merges main commit B with the run's head H into this tree T.
const COMMITS = { [M]: { tree: T, parents: [B, H] }, [M2]: { tree: T, parents: [B2, H] } };
const commit = (sha) => COMMITS[sha] ?? null;
const ctx = { repo: REPO, runId: 99, tree: T, commit, onMain: (sha) => sha === B || sha === B2 };
const paths = (on) => Object.fromEntries(KEYS.map((k) => [k, on.includes(k) ? 'true' : 'false']));
const ALL_ON = paths(['test', 'client', 'ui', 'preglednik', 'app', 'app-build', 'sistem', 'build', 'contract-drift']);

test('contract-drift is never off because this tree was green: the server moves without it', () => {
  const jobs = [...ALL_JOBS, { ...ALL_JOBS[0], name: 'contract-drift' }];
  assert.equal(decide(ALL_ON, [{ run: goodRun, jobs }]).outputs['contract-drift'], 'true');
});

test('a group is green only when it ran and every job of it succeeded', () => {
  assert.equal(groupGreen(ALL_JOBS.filter(j => j.name !== 'ui (unit 3/3)'), 'ui'), false);
  assert.equal(groupGreen(ALL_JOBS, 'app'), true);
  assert.equal(groupGreen(ALL_JOBS.filter(j => j.name !== 'app (6/24)'), 'app'), false);
  for (const count of [20, 24, 28, 32, 36]) {
    const jobs = Array.from({length: count}, (_, i) => ({name: `app (${i+1}/${count})`, conclusion: 'success'}));
    assert.equal(groupGreen(jobs, 'app'), true);
    for (const size of [19, 20, 24, 28, 32, 35].filter(size => size < count))
      assert.equal(groupGreen(jobs.slice(0, size), 'app'), false);
  }
  const dozen = Array.from({ length: 12 }, (_, i) => ({ name: 'app (' + (i + 1) + '/12)', conclusion: 'success' }));
  assert.equal(groupGreen(dozen, 'app'), false);
  assert.equal(groupGreen([...dozen, ...ALL_JOBS], 'app'), false);
  assert.equal(groupGreen(ALL_JOBS, 'sistem'), true);
  assert.equal(groupGreen(ALL_JOBS.filter(j => j.name !== 'sistem / sistem (4/4)'), 'sistem'), false);
  const oneShard = ALL_JOBS.map((j) => (j.name === 'app (6/24)' ? { ...j, conclusion: 'failure' } : j));
  assert.equal(groupGreen(oneShard, 'app'), false);
  assert.equal(groupGreen(ALL_JOBS, 'test'), true);
  for (const name of ['integrity', 'test (4/4)'])
    assert.equal(groupGreen(ALL_JOBS.filter(j => j.name !== name), 'test'), false);
  assert.equal(groupGreen(ALL_JOBS.map(j => j.name === 'integrity' ? {...j, steps: []} : j), 'test'), false);
  const skipped = ALL_JOBS.map((j) => (j.name === 'test (2/4)' ? { ...j, conclusion: 'skipped' } : j));
  assert.equal(groupGreen(skipped, 'test'), false);
  assert.equal(groupGreen([{ name: 'ui-baselines (1/3)', conclusion: 'success' }], 'ui'), false, 'ui-baselines is not ui');
  assert.equal(groupGreen([], 'test'), false);
});

test('after a partial re-run every job counts by its newest attempt, also the ones not re-run', () => {
  const ui = (name, conclusion, run_attempt, id) => ({ name, conclusion, run_attempt, id });
  const first = [ui('ui (checks)', 'failure', 1, 1), ui('ui (unit 2/3)', 'failure', 1, 2), ui('ui (unit 1/3)', 'success', 1, 3), ui('ui (unit 3/3)', 'success', 1, 6)];
  // Only ui (unit 2/3) was re-run: attempt 2 lists it alone, ui (checks) is still red.
  assert.equal(groupGreen([...first, ui('ui (unit 2/3)', 'success', 2, 4)], 'ui'), false);
  assert.equal(groupGreen([...first, ui('ui (unit 2/3)', 'success', 2, 4), ui('ui (checks)', 'success', 3, 5)], 'ui'), true);
  assert.equal(groupGreen([ui('ui (checks)', 'success', 1, 1), ui('ui (checks)', 'failure', 2, 2)], 'ui'), false, 'a newer red attempt wins');
});

test('a trusted run on the same tree turns every green group off, build too', () => {
  const { outputs, notes } = decide(ALL_ON, [{ run: goodRun, jobs: ALL_JOBS }]);
  for (const k of ['test', 'ui', 'preglednik', 'app', 'app-build', 'sistem', 'build']) assert.equal(outputs[k], 'false', k);
  assert.equal(outputs.client, 'true', 'client only steers steps inside ui');
  assert.equal(notes.length, 5);
  assert.match(notes.join('\n'), /sistem: already green on this tree in https:\/\/x\/runs\/7/);
});

// CI-NACRT-BRZO: a pull request that leaves draft on the same head has the tree
// its draft run checked. That run may only spare it the jobs it really ran.
test('a draft run on the same tree spares the full run only the quick checks', () => {
  const quick = (name) => name === 'changes' || name.startsWith('ui (');
  const draftJobs = ALL_JOBS.map((j) => ({ ...j, conclusion: quick(j.name) ? 'success' : j.name === 'ci-ok' ? 'failure' : 'skipped' }));
  assert.deepEqual(decide(ALL_ON, [{ run: goodRun, jobs: draftJobs }]).outputs, { ...ALL_ON, ui: 'false' });
  // GitHub lists a matrix job that was skipped once, under its raw name.
  const raw = draftJobs.filter((j) => j.conclusion !== 'skipped').concat(['test', 'build', 'preglednik', 'app', 'sistem'].map((name) => ({ name, conclusion: 'skipped' })));
  assert.deepEqual(decide(ALL_ON, [{ run: goodRun, jobs: raw }]).outputs, { ...ALL_ON, ui: 'false' });
});

test('without a trusted run the path outputs stay exactly as they are', () => {
  assert.deepEqual(decide(ALL_ON, []).outputs, ALL_ON);
  const docs = paths([]);
  assert.deepEqual(decide(docs, [{ run: goodRun, jobs: ALL_JOBS }]).outputs, docs, 'never turns a job on or off beyond the paths');
});

// CI-SISTEM-DIJELOVI-WEB: the system pass is four jobs; one that did not succeed runs all of them again.
test('only the green groups go off: one red part of sistem runs sistem again and keeps the build', () => {
  for (const part of ['1/4', '2/4', '3/4', '4/4']) {
    for (const conclusion of ['failure', 'cancelled', 'skipped']) {
      const jobs = ALL_JOBS.map((j) => (j.name === `sistem / sistem (${part})` ? { ...j, conclusion } : j));
      const { outputs } = decide(ALL_ON, [{ run: goodRun, jobs }]);
      assert.equal(outputs.sistem, 'true', `${part} ${conclusion}`);
      assert.equal(outputs.build, 'true');
      assert.equal(outputs.app, 'false');
    }
  }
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
  for (const k of ['test', 'ui', 'preglednik', 'app', 'app-build']) assert.equal(outputs[k], 'false', k);
  assert.doesNotMatch(notes.join('\n'), /sistem/);
  assert.equal(decide(paths(['test']), [], { train: true }).outputs.sistem, 'false', 'the train flag never turns a job on');
});

test('a run is trusted only from GitHub\'s record: another ci.yml pull request run of this repository whose recorded merge commit has this tree', () => {
  assert.equal(distrust(goodRun, ctx), '');
  const run = (over) => ({ ...goodRun, ...over });
  const cases = [
    ['this run', run({ id: 99 }), ctx],
    ['workflow', run({ path: '.github/workflows/other.yml' }), ctx],
    ['event push', run({ event: 'push' }), ctx],
    ['fork', run({ head_repository: { full_name: 'someone/fork' } }), ctx],
    ['no head', run({ head_sha: 'main' }), ctx],
    ['no pull request listed', run({ pull_requests: [] }), ctx],
    ['pull_requests missing', run({ pull_requests: undefined }), ctx],
    ['pull request into another branch', run({ pull_requests: [pr({ base: { ...pr().base, ref: 'vlak/x' } })] }), ctx],
    ['pull request of another repository', run({ pull_requests: [pr({ base: { ...pr().base, repo: { url: 'https://api.github.com/repos/someone/fork' } } })] }), ctx],
    ['pull request from another repository', run({ pull_requests: [pr({ head: { ...pr().head, repo: { url: 'https://api.github.com/repos/someone/fork' } } })] }), ctx],
    ['no merge commit recorded', run({ referenced_workflows: [] }), ctx],
    ['referenced_workflows missing', run({ referenced_workflows: undefined }), ctx],
    ['merge ref of another pull request', run({ referenced_workflows: [ref({ ref: 'refs/pull/6/merge' })] }), ctx],
    ['a branch, not the merge ref', run({ referenced_workflows: [ref({ ref: 'refs/heads/main' })] }), ctx],
    ['another reusable workflow', run({ referenced_workflows: [ref({ path: `${REPO}/.github/workflows/other.yml@${M}` })] }), ctx],
    ['sistem.yml of another repository', run({ referenced_workflows: [ref({ path: `someone/fork/${REFERENCED}@${M}` })] }), ctx],
    ['path pinned to another commit', run({ referenced_workflows: [ref({ path: `${REPO}/${REFERENCED}@${M2}` })] }), ctx],
    ['two different merge commits recorded', run({ referenced_workflows: [ref(), ref({ sha: M2, path: `${REPO}/${REFERENCED}@${M2}` })] }), ctx],
    ['merge commit not readable', goodRun, { ...ctx, commit: () => null }],
    ['not a merge commit', goodRun, { ...ctx, commit: () => ({ tree: T, parents: [H] }) }],
    ['merge of another head', run({ head_sha: 'c'.repeat(39) + 'd' }), ctx],
    ['base side not on main', goodRun, { ...ctx, onMain: () => false }],
    ['merge commit has another tree', goodRun, { ...ctx, tree: OTHER }],
    ['no tree here', goodRun, { ...ctx, tree: '' }],
  ];
  for (const [name, r, c] of cases) assert.notEqual(distrust(r, c), '', name);
  assert.equal(distrust({ ...goodRun, referenced_workflows: [ref(), ref()] }, ctx), '', 'the same merge commit twice is one');
});

test('what a marker says plays no part: a base someone picks so that it merges to this tree does not make a run trusted', () => {
  // Attack (ductura/sigurnosni-nalazi#96): the run really started on merge
  // commit M with another tree; some other base of main would merge with the
  // same head to this tree, and a marker could name it. Only M counts.
  const realOther = { ...ctx, commit: (sha) => (sha === M ? { tree: OTHER, parents: [B, H] } : commit(sha)) };
  assert.notEqual(distrust(goodRun, realOther), '');
  assert.equal(distrust.length, 2, 'distrust reads the run and the context, no marker');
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
  const out = trustedRuns(T, { github, repo: REPO, runId: 99, commit, onMain: ctx.onMain, log: (m) => said.push(m) });
  assert.deepEqual(out.map((v) => v.run.id), [7]);
  assert.deepEqual(said, ['run 9: not trusted (event push)', 'run 10: not read (gone)']);
});

test('git reads a merge commit\'s tree and parents and whether a commit is on main, from a shallow clone', () => {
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
    const merge = sh(origin, 'rev-parse', 'main');
    assert.deepEqual(gitCommit(merge), { tree, parents: [base, head] });
    assert.deepEqual(gitCommit(head), { tree: sh(origin, 'rev-parse', `${head}^{tree}`), parents: [sh(origin, 'rev-parse', `${head}^`)] });
    assert.equal(gitCommit('0'.repeat(40)), null, 'a missing commit');
    assert.equal(gitCommit('main'), null, 'not a sha');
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

test('ci.yml calls sistem.yml as a local reusable workflow, so GitHub records the merge commit of every run', () => {
  // The proof in distrust: run.referenced_workflows holds REFERENCED loaded
  // from refs/pull/<n>/merge. A remote or pinned reference would not be the
  // run's own merge commit, and without the call nothing is ever trusted.
  assert.equal(ci.jobs.sistem.uses, `./${REFERENCED}`);
  assert.equal(ci.on.pull_request !== undefined || (Array.isArray(ci.on) && ci.on.includes('pull_request')), true);
});
