// Canonical contracts must come from the server checkout that Sistem runs,
// never a duplicated frontend fixture. Included by pnpm test:helpers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  assert.equal(job.steps[gate].if, undefined, 'cannot silently skip the compatibility gate');
  assert.equal(job.steps[gate]['continue-on-error'], undefined, 'incompatible responses fail Sistem and ci-ok');
  assert.equal(job.steps[gate]['working-directory'], 'Institution_front_web_chrome');
});
