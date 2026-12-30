import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Reporter, { fileTimes } from '../../scripts/ci/impact-reporter.mjs';

test('traffic only changes full matrix width for ordinary PRs, never the default or train', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-impact-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [runs, regular, expected] of [['59', 'true', 16], ['60', 'true', 12], ['120', 'false', 16], ['?', 'true', 16]]) {
    const out = join(dir, runs);
    execFileSync(process.execPath, ['scripts/ci/ci-impact.mjs'], {
      env: { ...process.env, QUEUE_SECONDS: runs, REGULAR_PR: regular, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: join(dir, 'summary') },
    });
    const output = readFileSync(out, 'utf8');
    assert.equal(JSON.parse(output.slice('shards='.length)).length, expected);
    assert.doesNotMatch(output, /preview=/, 'missing diff means full suite');
  }
});

test('passive reporter counts missed failures, never supplies a replacement result', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-report-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const summary = join(dir, 'summary');
  const env = process.env;
  t.after(() => { process.env = env; });
  process.env = { ...env, GITHUB_STEP_SUMMARY: summary, MEASURE_APP: 'false', IMPACT_FILES: '["a.spec.ts"]' };
  const reporter = new Reporter();
  const result = (file, status) => ({ location: { file: join(dir, file) }, outcome: () => status });
  reporter.onBegin({ rootDir: dir }, { allTests: () => [
    result('a.spec.ts', 'unexpected'), result('b.spec.ts', 'unexpected'), result('c.spec.ts', 'expected'),
  ] });
  t.mock.method(console, 'warn', () => {});
  assert.equal(reporter.onEnd(), undefined);
  assert.match(readFileSync(summary, 'utf8'), /1 od 2/);
});

test('nightly samples sum final attempts by file and keep skipped specs', () => {
  const sample = (file, ...durations) => ({ location: { file: '/app/' + file }, results: durations.map(duration => ({ duration })) });
  const result = fileTimes('/app', [sample('a', 100, 4), sample('a', 7), sample('b')]);
  assert.deepEqual({ ...result }, { a: 11, b: 0 });
});
