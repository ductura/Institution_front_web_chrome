// CI-BRZ-WEB-5MIN: the job `build` reuses the host build of an earlier run of the same git tree, and
// the unit tests of `ui` run in three legs that still cover every workspace package exactly once.
// The scripts of the workflow run here as they are, with fake gh and pnpm on PATH.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDocument } from 'yaml';

const workflow = parseDocument(readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8'), { uniqueKeys: true }).toJS();
const build = workflow.jobs.build;
const ui = workflow.jobs.ui;
const reuse = build.steps.find((s) => s.id === 'reuse');
const unitStep = ui.steps.find((s) => typeof s.run === 'string' && s.run.includes('# unit-legs:begin'));

const REPO_ID = 1001;
const FORK_ID = 2002;
const artifact = (runId, created, { expired = false, head = REPO_ID, repo = REPO_ID } = {}) => ({
  expired,
  created_at: created,
  workflow_run: { id: runId, repository_id: repo, head_repository_id: head },
});

/** Runs the reuse block in a fresh git repository; `gh` prints `ghOut` (or fails). Returns its outputs. */
function runReuse({ ghOut, ghFails = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ci-reuse-'));
  try {
    const repo = join(root, 'repo');
    const bin = join(root, 'bin');
    mkdirSync(repo);
    mkdirSync(bin);
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: repo, encoding: 'utf8' });
    git('init', '-q');
    writeFileSync(join(repo, 'a.txt'), 'a\n');
    git('add', 'a.txt');
    git('commit', '-qm', 'a');
    const tree = git('rev-parse', 'HEAD^{tree}').stdout.trim();
    writeFileSync(join(root, 'gh.json'), JSON.stringify(ghOut ?? { artifacts: [] }));
    writeFileSync(join(bin, 'gh'), ghFails ? '#!/bin/bash\nexit 1\n' : `#!/bin/bash\necho "$*" > "${join(root, 'gh.args')}"\ncat "${join(root, 'gh.json')}"\n`);
    chmodSync(join(bin, 'gh'), 0o755);
    const out = join(root, 'out');
    writeFileSync(out, '');
    const r = spawnSync('bash', ['-c', reuse.run], {
      cwd: repo,
      encoding: 'utf8',
      env: { PATH: `${bin}:${process.env.PATH}`, GITHUB_OUTPUT: out, REPO: 'o/r', REPO_ID: String(REPO_ID), RUNNER_OS: 'Linux', RUNNER_ARCH: 'X64', GH_TOKEN: 'x' },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const outputs = Object.fromEntries(readFileSync(out, 'utf8').trim().split('\n').map((l) => l.split(/=(.*)/s).slice(0, 2)));
    let args = '';
    try { args = readFileSync(join(root, 'gh.args'), 'utf8').trim(); } catch { /* gh failed */ }
    return { tree, outputs, args };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('reuse: the artifact name is the git tree of the checkout, and gh asks for exactly that name', () => {
  const { tree, outputs, args } = runReuse();
  assert.match(tree, /^[0-9a-f]{40}$/);
  assert.equal(outputs.name, `app-build-tree-linux-x64-${tree}`);
  assert.equal(args, `api repos/o/r/actions/artifacts?name=app-build-tree-linux-x64-${tree}&per_page=100`);
  assert.equal(outputs['run-id'], '', 'no earlier build: build');
});

test('reuse: the newest unexpired build of this repository, never a fork, an expired one or another repository', () => {
  const ghOut = {
    artifacts: [
      artifact(11, '2026-12-12T10:00:00Z'),
      artifact(12, '2026-12-12T11:00:00Z'),
      artifact(13, '2026-12-12T12:00:00Z', { head: FORK_ID }),
      artifact(14, '2026-12-12T13:00:00Z', { expired: true }),
      artifact(15, '2026-12-12T14:00:00Z', { repo: FORK_ID, head: FORK_ID }),
    ],
  };
  assert.equal(runReuse({ ghOut }).outputs['run-id'], '12');
  assert.equal(runReuse({ ghOut: { artifacts: ghOut.artifacts.slice(2) } }).outputs['run-id'], '', 'only fork, expired and foreign builds: build');
});

test('reuse: a failed lookup or an odd answer means a fresh build, never a failed job', () => {
  assert.equal(runReuse({ ghFails: true }).outputs['run-id'], '');
  assert.equal(runReuse({ ghOut: { message: 'Not Found' } }).outputs['run-id'], '');
  assert.equal(runReuse({ ghOut: { artifacts: [{ ...artifact(1, 'x'), workflow_run: { id: '1; rm -rf /', repository_id: REPO_ID, head_repository_id: REPO_ID } }] } }).outputs['run-id'], '');
});

test('build: install and build run only without an earlier build, the check and the upload always', () => {
  const steps = build.steps;
  assert.deepEqual(build.permissions, { contents: 'read', actions: 'read' }, 'reads artifacts, writes nothing');
  const at = (pred) => steps.findIndex(pred);
  const reuseAt = at((s) => s.id === 'reuse');
  assert.equal(reuseAt, 1, 'right after the checkout');
  const fresh = "steps.reuse.outputs.run-id == ''";
  for (const s of steps.slice(reuseAt + 1)) {
    const what = s.name ?? s.uses ?? s.run;
    if (/pnpm install|pnpm run build/.test(s.run ?? '') || String(s.uses).startsWith('pnpm/action-setup@')) assert.equal(s.if, fresh, what);
  }
  const download = steps.find((s) => String(s.uses).startsWith('actions/download-artifact@'));
  assert.equal(download.if, "steps.reuse.outputs.run-id != ''");
  assert.deepEqual(download.with, {
    name: '${{ steps.reuse.outputs.name }}',
    path: 'packages/app/.next',
    'run-id': '${{ steps.reuse.outputs.run-id }}',
    'github-token': '${{ github.token }}',
  });
  const check = at((s) => s.run === 'node scripts/ci/middleware-manifest.mjs');
  assert.equal(steps[check].if, undefined, 'the middleware check runs on a reused build too');
  assert.ok(check > at((s) => s.run === 'pnpm run build') && check > steps.indexOf(download));
  const uploads = steps.filter((s) => String(s.uses).startsWith('actions/upload-artifact@'));
  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].with.name, 'app-build');
  assert.equal(uploads[0].if, undefined, 'this run always has its own app-build');
  assert.equal(uploads[1].with.name, '${{ steps.reuse.outputs.name }}');
  assert.equal(uploads[1].if, `${fresh} && github.event_name == 'pull_request'`, 'only an original pull request build is kept under the tree name');
  for (const u of uploads) assert.equal(u.with.path, 'packages/app/.next\n!packages/app/.next/cache\n');
  assert.ok(steps.indexOf(uploads[0]) > check, 'nothing is uploaded before the middleware check');
});

/** Runs the unit-legs block for one leg with a fake pnpm; returns its arguments (or the failure). */
function runLeg(leg, env = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ci-legs-'));
  try {
    const bin = join(root, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'pnpm'), `#!/bin/bash\nprintf '%s\\n' "$@" > "${join(root, 'args')}"\n`);
    chmodSync(join(bin, 'pnpm'), 0o755);
    const r = spawnSync('bash', ['-c', unitStep.run], {
      cwd: new URL('../..', import.meta.url).pathname,
      encoding: 'utf8',
      env: { PATH: `${bin}:${process.env.PATH}`, ...unitStep.env, LEG: String(leg), ...env },
    });
    if (r.status !== 0) return { status: r.status, out: r.stdout + r.stderr };
    return { status: 0, args: readFileSync(join(root, 'args'), 'utf8').trim().split('\n') };
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test('unit: three legs; leg 3 is the negation of legs 1 and 2, the root in none', () => {
  assert.deepEqual(ui.strategy.matrix.include.filter((p) => p.part === 'unit').map((p) => [p.leg, p.of]), [[1, 3], [2, 3], [3, 3]]);
  assert.equal(unitStep.if, "matrix.part == 'unit'");
  assert.equal(unitStep.env.LEG, '${{ matrix.leg }}');
  assert.deepEqual(runLeg(1).args, ['-r', '--filter', './packages/app', '--filter', '!{.}', 'run', 'test']);
  assert.deepEqual(runLeg(2).args, ['-r', '--filter', './packages/editor-core', '--filter', './packages/lekta', '--filter', '!{.}', 'run', 'test']);
  assert.deepEqual(runLeg(3).args, ['-r', '--filter', '!./packages/app', '--filter', '!./packages/editor-core', '--filter', '!./packages/lekta', '--filter', '!{.}', 'run', 'test']);
});

test('unit: a leg path that is not a workspace package or an unknown leg fails', () => {
  const missing = runLeg(3, { UNIT_2: './packages/editor-core ./packages/no-such-package' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.out, /no-such-package is not a workspace package/);
  assert.notEqual(runLeg(4).status, 0);
});
