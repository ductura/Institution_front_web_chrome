// Canonical contracts must come from the server checkout that Sistem runs,
// never a duplicated frontend fixture. Included by pnpm test:helpers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';

const doc = parseDocument(readFileSync(new URL('../../.github/workflows/sistem.yml', import.meta.url), 'utf8'), { uniqueKeys: true });
assert.equal(doc.errors.length, 0);
const job = doc.toJS().jobs.sistem;

test('canonical responses are checked against the exact server checkout before the stack starts', () => {
  assert.equal(job.env.STOG_SERVER_DIR, '${{ github.workspace }}/Institution_server');
  const checkout = job.steps.findIndex((step) => step.with?.repository === 'ductura/Institution_server');
  const install = job.steps.findIndex((step) => step.name === 'Install src/client');
  const gate = job.steps.findIndex((step) => step.run === 'pnpm --dir src/client exec vitest run --root ../.. --config src/client/vitest.config.ts e2e/contracts/canonical-server.test.ts');
  const stack = job.steps.findIndex((step) => String(step.run ?? '').includes('scripts/lokalno/lokalno.ts'));
  assert.ok(checkout >= 0 && install > checkout && gate > install && stack > gate);
  assert.equal(job.steps[checkout].with.path, 'Institution_server');
  assert.equal(job.steps[gate].env, undefined, 'cannot substitute copied frontend vectors for the shared server checkout');
  // CI-SISTEM-DIJELOVI-WEB: one part of the matrix runs it, always, and ci-ok needs every part.
  const only = /^\$\{\{ matrix\.shard == '([^']+)' \}\}$/.exec(job.steps[gate].if ?? '');
  assert.ok(only, 'the gate depends on the part and on nothing else');
  assert.equal(job.strategy.matrix.shard.filter((shard) => shard === only[1]).length, 1, 'cannot silently skip the compatibility gate');
  assert.equal(job.steps[gate]['continue-on-error'], undefined, 'incompatible responses fail Sistem and ci-ok');
  assert.equal(job.steps[gate]['working-directory'], 'Institution_front_web_chrome');
});

test('Playwright discovers every browser spec without loading the Vitest contract suite', () => {
  const root = new URL('../../', import.meta.url);
  const temp = mkdtempSync(join(tmpdir(), 'ductura-playwright-discovery-'));
  try {
    const reportFile = join(temp, 'report.json');
    const discovery = spawnSync(process.execPath, [
      fileURLToPath(new URL('node_modules/@playwright/test/cli.js', root)),
      'test', '--list', '--reporter=json', '--project=chromium',
    ], {
      cwd: root,
      // Register the stack/fixture specs too; --list never starts their servers.
      env: {
        ...process.env, CI: 'true', PLAYWRIGHT_JSON_OUTPUT_FILE: reportFile,
        DUCTURA_STOG: '1', DUCTURA_VAL5_FIXTURE: '1', DUCTURA_PREDAJE_FIXTURE: '1',
        DUCTURA_ETAPE_OBLAK_FIXTURE: '1', DUCTURA_ETAPE_VERZIJE_FIXTURE: '1',
      },
      encoding: 'utf8', timeout: 30_000,
    });
    assert.equal(discovery.status, 0, discovery.stderr || discovery.stdout);
    const report = JSON.parse(readFileSync(reportFile, 'utf8'));
    assert.deepEqual(report.errors, [], 'each discovered file must load in its own runner');
    const found = new Set();
    function collect(suite) {
      for (const spec of suite.specs ?? []) found.add(spec.file);
      for (const child of suite.suites ?? []) collect(child);
    }
    collect(report);
    const expected = readdirSync(new URL('e2e/', root), { recursive: true })
      .filter((file) => /\.spec\.[cm]?[jt]sx?$/.test(file))
      .map((file) => file.replaceAll('\\', '/'));
    assert.ok(expected.length > 0);
    assert.deepEqual([...found].sort(), expected.sort(), 'runner isolation must retain every browser spec');
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
