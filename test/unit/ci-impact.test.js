import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { matrix, otherJobs } from '../../scripts/ci/ci-impact.mjs';
import Reporter, { fileTimes } from '../../scripts/ci/impact-reporter.mjs';

test('size the full matrix from other jobs, protecting main and trains under pressure', () => {
  for (const [load, regular, expected] of [[0, true, 36], [4, false, 36], [5, true, 32],
    [8, false, 32], [9, true, 28], [12, false, 28], [13, true, 24],
    [23, true, 24], [24, true, 20], [60, false, 24], [null, true, 24], [-1, true, 24]]) {
    assert.deepEqual(matrix(load, regular), Array.from({ length: expected }, (_, i) => `${i+1}/${expected}`));
  }
});

test('load includes queued jobs, excludes the current run and falls back on missing data', async () => {
  const answer = data => ({ ok: true, json: async () => data });
  const runs = answer({ workflow_runs: [{ id: 8, status: 'queued' }, { id: 7, status: 'in_progress' }, { id: 9, status: 'completed' }] });
  const jobs = ['completed', 'queued', 'in_progress'].map(status => ({status}));
  const request = n => async url => url.includes('/runs?') ? runs : answer({jobs, total_count:n});
  assert.equal(await otherJobs('org/web', '7', request(3)), 2);
  assert.equal(await otherJobs('org/web', '7', request(4)), null);
  assert.equal(await otherJobs('org/web', '7', async () => ({ok:false})), null);
  assert.equal(await otherJobs('org/web', '7', async () => { throw Error('timeout'); }), null);
});

test('concurrent PRs account for a pending matrix only during preparation', async () => {
  const sample = async (names, name = 'CI') => {
    const jobs = names.map(name => ({ name, status: 'in_progress' }));
    const load = await otherJobs('org/web', '7', async url => ({ ok: true, json: async () =>
      url.includes('/runs?') ? { workflow_runs: [{ id: 8, name, status: 'queued' }] }
        : { jobs, total_count: jobs.length } }));
    return load;
  };
  for (const names of [[], ['quick'], ['changes'], ['build', 'test']]) {
    const load = await sample(names);
    assert.equal(matrix(load, true).length, 20);
    assert.equal(matrix(load, false).length, 24);
  }
  assert.equal(await sample(['build'], 'Other'), 1);
  assert.equal(await sample(['app (1/20)', 'build']), 2);
  assert.equal(await sample(['ci-ok']), 1);
  assert.equal(await sample(['build', ...Array(25).fill('test')]), 26);
});

test('missing telemetry still produces the full default matrix', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-impact-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = join(dir, 'output');
  execFileSync(process.execPath, ['scripts/ci/ci-impact.mjs', '--capacity'], {
    env: { ...process.env, SAMPLE_APP_LOAD: 'false', GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: join(dir, 'summary') },
  });
  const output = readFileSync(out, 'utf8');
  assert.deepEqual(JSON.parse(output.slice('shards='.length)), matrix());
  assert.doesNotMatch(output, /preview=/, 'missing diff means full suite');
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

test('a burst of CI runs uses the busy pool without unbounded job lookups', async () => {
  const workflow_runs = Array.from({ length: 5 }, (_, id) => ({ id, status: 'queued', name: 'CI' }));
  const load = await otherJobs('org/web', '7', async url => {
    assert.ok(url.includes('/runs?'));
    return { ok: true, json: async () => ({ workflow_runs }) };
  });
  assert.equal(matrix(load, true).length, 20);
  assert.equal(matrix(load, false).length, 24);
});
