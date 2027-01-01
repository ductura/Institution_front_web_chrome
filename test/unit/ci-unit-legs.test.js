// CI-BRZ-WEB-5MIN: the unit tests of `ui` run in three legs that still cover every workspace package
// exactly once. The script of the workflow runs here as it is, with a fake pnpm on PATH.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDocument } from 'yaml';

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
  assert.equal(unitStep.if, "matrix.part == 'unit' && needs.changes.outputs.ui-scope != 'related'");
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
