// CI-BRZ-WEB-5MIN: the unit tests of `ui` run in three legs that still cover every workspace package
// exactly once. The script of the workflow runs here as it is, with a fake pnpm on PATH.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseDocument } from 'yaml';
import { groupGreen } from '../../scripts/ci/vec-zeleno.mjs';
import { treeReaders } from '../../scripts/ci/draft-tests.mjs';

const workflow = parseDocument(readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8'), { uniqueKeys: true }).toJS();
const ui = workflow.jobs.ui;
const unitStep = ui.steps.find((s) => typeof s.run === 'string' && s.run.includes('# unit-legs:begin'));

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

/** Runs one leg in a repository whose HEAD merges a change of `files`; returns every pnpm call. */
function runDraft(leg, files, { merge = true, draft = 'true' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'ci-nacrt-'));
  try {
    const bin = join(root, 'bin');
    const repo = join(root, 'repo');
    const put = (path, text) => {
      mkdirSync(dirname(join(repo, path)), { recursive: true });
      writeFileSync(join(repo, path), text);
    };
    const env = { PATH: `${bin}:${process.env.PATH}`, HOME: root, GIT_CONFIG_NOSYSTEM: '1' };
    const git = (...args) => {
      const r = spawnSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.invalid', ...args], { cwd: repo, encoding: 'utf8', env });
      assert.equal(r.status, 0, r.stderr);
    };
    mkdirSync(bin);
    writeFileSync(join(bin, 'pnpm'), `#!/bin/bash\necho "$*" >> "${join(root, 'calls')}"\n`);
    chmodSync(join(bin, 'pnpm'), 0o755);
    const { UNIT_1, UNIT_2, UNIT_WHOLE } = unitStep.env;
    for (const p of [UNIT_1, UNIT_2, UNIT_WHOLE].join(' ').split(' ')) put(`${p}/package.json`, '{}');
    git('init', '-q', '-b', 'main');
    git('add', '.');
    git('commit', '-q', '-m', 'base');
    git('switch', '-q', '-c', 'change');
    for (const f of files) put(f, 'changed');
    git('add', '.');
    git('commit', '-q', '-m', 'change');
    if (merge) {
      git('switch', '-q', 'main');
      git('merge', '-q', '--no-ff', '-m', 'merge', 'change');
    }
    const r = spawnSync('bash', ['-c', unitStep.run], { cwd: repo, encoding: 'utf8', env: { ...env, ...unitStep.env, LEG: String(leg), DRAFT: draft } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    return readFileSync(join(root, 'calls'), 'utf8').replaceAll(realpathSync(repo), 'REPO').replaceAll(repo, 'REPO').trim().split('\n');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
const AFFECTED = "--filter !{.} --workspace-concurrency=1 exec node REPO/scripts/ci/draft-tests.mjs HEAD^1 .";
const WHOLE = unitStep.env.UNIT_WHOLE.split(' ');
const notWhole = WHOLE.map((p) => `--filter !${p}`).join(' ');

test('unit on a draft: affected tests and guards; the packages of UNIT_WHOLE run whole, once', () => {
  assert.deepEqual(runDraft(1, ['src/a.ts']), [`-r --filter ./packages/app ${notWhole} ${AFFECTED}`]);
  assert.deepEqual(runDraft(2, ['src/a.ts']), [`-r --filter ./packages/editor-core --filter ./packages/lekta ${notWhole} ${AFFECTED}`]);
  assert.deepEqual(runDraft(3, ['src/a.ts']), [
    `-r ${WHOLE.map((p) => `--filter ${p}`).join(' ')} run test`,
    `-r --filter !./packages/app --filter !./packages/editor-core --filter !./packages/lekta ${notWhole} ${AFFECTED}`,
  ]);
});

test('unit runs every test outside draft, on a change of configuration and without a merge commit', () => {
  const full = ['-r --filter ./packages/app --filter !{.} run test'];
  for (const draft of ['false', '']) assert.deepEqual(runDraft(1, ['src/a.ts'], { draft }), full, draft);
  for (const f of ['package.json', 'pnpm-lock.yaml', 'packages/ui/package.json', 'packages/app/vitest.config.ts', 'src/components/vitest.alias.ts', 'src/client/tsconfig.json', 'scripts/vitest-contract-data.ts', 'scripts/ci/x.mjs', '.github/workflows/ci.yml']) {
    assert.deepEqual(runDraft(1, ['src/a.ts', f]), full, f);
  }
  assert.deepEqual(runDraft(1, ['src/a.ts'], { merge: false }), full);
});

test('the affected mode reaches every package: each one outside UNIT_WHOLE runs Vitest', () => {
  const root = new URL('../../', import.meta.url).pathname;
  const manifests = spawnSync('git', ['ls-files', 'packages/*/package.json', 'catalog/package.json', 'src/*/package.json', 'scripts/forbidden-terms/package.json'], { cwd: root, encoding: 'utf8' }).stdout.trim().split('\n');
  const odd = manifests.filter((m) => {
    const script = JSON.parse(readFileSync(join(root, m), 'utf8')).scripts?.test;
    return script !== undefined && !/^vitest run( --coverage)?$/.test(script);
  });
  for (const m of odd) assert.ok(WHOLE.includes(`./${dirname(m)}`), `${m} needs UNIT_WHOLE`);
});

test('a draft leg can not pass for a full one: its job has another name and vec-zeleno does not take it', () => {
  const draft = "github.event_name == 'pull_request' && github.event.pull_request.draft";
  assert.ok(ui.name.endsWith(`\${{ ${draft} && ', nacrt' || '' }})`), ui.name);
  assert.equal(unitStep.env.DRAFT, `\${{ ${draft} }}`);
  const jobs = (suffix) => ['checks', 'unit 1/3', 'unit 2/3', 'unit 3/3'].map((n, id) => ({ id, name: `ui (${n}${suffix})`, conclusion: 'success' }));
  assert.equal(groupGreen(jobs(''), 'ui'), true);
  assert.equal(groupGreen(jobs(', nacrt'), 'ui'), false);
  assert.equal(groupGreen([...jobs('').slice(0, 3), ...jobs(', nacrt')], 'ui'), false);
});

// Review of #4192: a guard imports nothing it checks, so --changed alone leaves it out.
const ROOT = new URL('../../', import.meta.url).pathname;
const unitTests = () => spawnSync('git', ['ls-files', 'packages', 'catalog', 'src'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  .stdout.split('\n').filter((f) => /\.test\.(ts|tsx|mts)$/.test(f));

test('a draft always runs the guards: every test that reads the tree is found', () => {
  const tests = unitTests();
  const found = new Set(treeReaders(tests.map((f) => join(ROOT, f))));
  const missed = tests.filter((f) => /\b(readFileSync|readdirSync|execFileSync|spawnSync)\(|import\.meta\.glob/.test(readFileSync(join(ROOT, f), 'utf8')) && !found.has(join(ROOT, f)));
  assert.deepEqual(missed, []);
  for (const f of ['packages/app/src/host/teacher-student-border.test.ts', 'packages/app/src/host/no-direct-api.test.ts', 'src/client/no-direct-api.test.ts', 'src/client/device-forget.test.ts']) {
    assert.ok(found.has(join(ROOT, f)), f);
  }
  assert.ok(found.size < tests.length / 2, 'ordinary unit tests are not guards');
});

test('treeReaders follows relative imports to the module that reads', () => {
  const root = mkdtempSync(join(tmpdir(), 'ci-cuvari-'));
  try {
    const put = (name, text) => (writeFileSync(join(root, name), text), join(root, name));
    put('read.ts', 'import { readFileSync } from "node:fs";\nexport const r = readFileSync;\n');
    put('helper.ts', 'export { r } from "./read";\nimport "./loop";\n');
    put('loop.ts', 'import "./helper";\n');
    const guard = put('guard.test.ts', 'import { r } from "./helper";\nr;\n');
    const plain = put('plain.test.ts', 'import "./loop.css";\nimport { expect } from "vitest";\n');
    assert.deepEqual(treeReaders([guard, plain]), [guard]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
