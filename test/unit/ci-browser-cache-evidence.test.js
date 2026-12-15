import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'yaml';

const workflow = parse(readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8'));
const steps = workflow.jobs.test.steps;
const summary = steps.find((step) => step.name === 'Browser cache evidence');

test('cache evidence cannot make installation or functional tests optional', () => {
  assert.ok(summary);
  assert.equal(summary['continue-on-error'], true, 'only the new diagnostic step is optional');
  assert.equal(summary.if, undefined);
  const installs = steps.filter((step) => step.run?.includes('pw-install-deps.sh'));
  const suite = steps.find((step) => step.run === 'pnpm run test:functional');
  for (const step of [...installs, suite]) assert.equal(step['continue-on-error'], undefined);
  const save = steps.find((step) => step.name === 'Save the system package cache');
  assert.ok(steps.indexOf(save) < steps.indexOf(summary));
  assert.ok(steps.indexOf(summary) < steps.indexOf(suite));
  assert.equal(summary.env.SETUP_STARTED, '${{ steps.pw.outputs.setup-start }}');
  assert.equal(summary.env.APT_MATCHED_KEY, '${{ steps.apt-cache.outputs.cache-matched-key }}');
  assert.equal(summary.env.APT_RESTORED_PACKAGES, '${{ steps.apt-unpack.outputs.count }}');
});

function render(env, invalidDestination = false) {
  const dir = mkdtempSync(join(tmpdir(), 'browser-cache-evidence-'));
  try {
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'date'), '#!/usr/bin/env bash\necho 160\n', { mode: 0o755 });
    const destination = join(dir, invalidDestination ? 'missing/summary.md' : 'summary.md');
    const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', summary.run], {
      encoding: 'utf8',
      env: {
        ...process.env, PATH: `${bin}:${process.env.PATH}`, GITHUB_STEP_SUMMARY: destination,
        CI_EVENT: 'pull_request', CI_REF: 'refs/pull/42/merge', RUNNER_IMAGE: 'ubuntu26-example',
        RUNNER_ARCH: 'X64', PLAYWRIGHT_VERSION: '1.65.2', SETUP_STARTED: '100',
        BROWSER_CACHE_HIT: '', APT_CACHE_HIT: '', APT_MATCHED_KEY: '', APT_RESTORED_PACKAGES: '0',
        ...env,
      },
    });
    return { ...result, summary: result.status === 0 ? readFileSync(destination, 'utf8') : '' };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

for (const [state, env] of [
  ['miss', {}],
  ['partial', { APT_CACHE_HIT: 'false', APT_MATCHED_KEY: 'apt-X64-ubuntu26-example-pw1.65.2', APT_RESTORED_PACKAGES: '21' }],
  ['exact', { APT_CACHE_HIT: 'true', APT_MATCHED_KEY: 'apt-root-X64-ubuntu26-example-pw1.65.2', APT_RESTORED_PACKAGES: '214', BROWSER_CACHE_HIT: 'true' }],
]) {
  test(`cache evidence reports ${state} without overstating the timed interval`, () => {
    const result = render(env);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.summary.includes(`APT cache: \`${state}\``));
    assert.ok(result.summary.includes(`Browser binaries exact hit: \`${env.BROWSER_CACHE_HIT || 'false'}\``));
    assert.ok(result.summary.includes(`Restored APT key: \`${env.APT_MATCHED_KEY || 'none'}\``));
    assert.match(result.summary, /Setup before tests: 60 s/);
    assert.match(result.summary, /restores \+ install \+ APT save/);
    assert.match(result.summary, /Post Browser cache.*separately/);
    assert.match(result.summary, /refs\/pull\/42\/merge/);
  });
}

test('an unwritable summary fails only the optional diagnostic step', () => {
  const result = render({}, true);
  assert.notEqual(result.status, 0);
  assert.equal(summary['continue-on-error'], true);
});
