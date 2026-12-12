// CI-BRZ-WEB-SHARD: the shards of the CI job `app` split the spec files by
// measured time (scripts/ci/pw-shard-plan.mjs, pw-shard-timings.json), and
// every spec file still runs, on exactly one shard.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';
import {
  FILE_OVERHEAD_MS,
  TIMINGS,
  filesOfReport,
  listFiles,
  parseShard,
  plan,
  timingsOfLog,
} from '../../scripts/ci/pw-shard-plan.mjs';

const files = Array.from({ length: 60 }, (_, i) => `e2e/a${String(i).padStart(2, '0')}.spec.ts`);
const timings = Object.fromEntries(files.map((f, i) => [f, ((i * 7919) % 50_000) + 100]));
const load = (shard, table) => shard.reduce((sum, f) => sum + (table[f] ?? 0) + FILE_OVERHEAD_MS, 0);
const spread = (shards, table) => {
  const loads = shards.map((s) => load(s, table));
  return Math.max(...loads) - Math.min(...loads);
};

test('every file is on exactly one shard', () => {
  for (const count of [1, 2, 6, 7]) {
    const shards = plan(files, timings, count);
    assert.equal(shards.length, count);
    assert.deepEqual(shards.flat().sort(), [...files].sort());
  }
  assert.deepEqual(plan(files, timings, 1)[0], [...files].sort(), '1/1 is every file (ci:local)');
});

test('the plan is deterministic, whatever the order of the listed files', () => {
  assert.deepEqual(plan([...files].reverse(), timings, 6), plan(files, timings, 6));
  assert.deepEqual(plan([...files, files[0]], timings, 6), plan(files, timings, 6), 'a duplicate is one file');
});

test('it balances by time, not by count', () => {
  const skewed = { ...timings, [files[0]]: 400_000 };
  const shards = plan(files, skewed, 6);
  const slow = shards.find((s) => s.includes(files[0]));
  assert.deepEqual(slow, [files[0]], 'the slow file has a shard of its own');
  // By count (Playwright's --shard) the shards differ by a whole slow file.
  const byCount = Array.from({ length: 6 }, (_, i) => [...files].sort().slice(i * 10, i * 10 + 10));
  assert.ok(spread(plan(files, timings, 6), timings) < spread(byCount, timings) / 4);
});

test('a file the timing table does not know still runs, once, at the median cost', () => {
  const fresh = 'e2e/brand-new.spec.ts';
  const shards = plan([...files, fresh], timings, 6);
  assert.equal(shards.flat().filter((f) => f === fresh).length, 1);
  assert.deepEqual(plan(files, {}, 3).flat().sort(), [...files].sort(), 'an empty table still covers every file');
  const broken = { ...timings, [files[1]]: -5, [files[2]]: Number.NaN, [files[3]]: '7' };
  assert.deepEqual(plan(files, broken, 6).flat().sort(), [...files].sort());
});

test('fewer files than shards, and a bad shard count', () => {
  assert.deepEqual(plan(files.slice(0, 2), timings, 6).flat().sort(), files.slice(0, 2));
  for (const bad of [0, -1, 1.5, Number.NaN]) assert.throws(() => plan(files, timings, bad), /shard count/);
});

test('the shard argument is i/n with 1 <= i <= n', () => {
  assert.deepEqual(parseShard('3/6'), [3, 6]);
  assert.deepEqual(parseShard('1/1'), [1, 1]);
  for (const bad of ['0/6', '7/6', '6', '', undefined, '1/0', 'a/b', '1/6 ', '--shard=1/6']) {
    assert.throws(() => parseShard(bad), /shard must be/, String(bad));
  }
});

test('timings from the list reporter: ms, s and m; failed counts, skipped is 0', () => {
  const log = [
    '2026-12-08T20:47:09.1Z   ✓    3 [chromium] › e2e/a.spec.ts:197:5 › A › keys (12.1s)',
    '2026-12-08T20:47:09.5Z   ✓    1 [chromium] › e2e/a.spec.ts:238:9 › A › light › axe (500ms)',
    '  ✘    2 [chromium] › e2e/a11y/b.spec.ts:1:1 › B (1.5m)',
    '  -   16 [chromium] › e2e/c.spec.ts:125:3 › 1440: prototype and app',
    '  ✓   17 [chromium] › tests/mobile/m.spec.ts:9:1 › title with (parens) (2s)',
    'Running 175 tests using 3 workers',
    '  175 passed (6.6m)',
  ].join('\n');
  assert.deepEqual(timingsOfLog(log), {
    'e2e/a.spec.ts': 12_600,
    'e2e/a11y/b.spec.ts': 90_000,
    'e2e/c.spec.ts': 0,
    'tests/mobile/m.spec.ts': 2000,
  });
});

test('files of a --list report: nested suites, load errors fail', () => {
  const report = {
    suites: [
      { file: 'e2e/b.spec.ts', specs: [{}], suites: [{ file: 'e2e/b.spec.ts', specs: [{}] }] },
      { file: 'e2e/a.spec.ts', specs: [], suites: [{ file: 'e2e/a.spec.ts', specs: [{}] }] },
      { file: 'e2e/empty.spec.ts', specs: [], suites: [] },
    ],
  };
  assert.deepEqual(filesOfReport(report), ['e2e/a.spec.ts', 'e2e/b.spec.ts']);
  assert.throws(() => filesOfReport({ ...report, errors: [{ message: 'SyntaxError' }] }), /SyntaxError/);
  assert.throws(() => filesOfReport({ suites: [] }), /no spec file/);
});

const table = JSON.parse(readFileSync(TIMINGS, 'utf8'));

test('the timing table holds spec paths and non-negative whole milliseconds', () => {
  const entries = Object.entries(table);
  assert.ok(entries.length > 50, 'a measured table, not a stub');
  for (const [f, ms] of entries) {
    assert.match(f, /^(e2e|tests\/mobile)\/[\w./-]+\.spec\.ts$/, f);
    assert.ok(Number.isInteger(ms) && ms >= 0, `${f}: ${ms}`);
  }
  assert.deepEqual(Object.keys(table), Object.keys(table).sort(), 'sorted, so a refresh diffs well');
});

const workflow = parseDocument(readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')).toJS();
const app = workflow.jobs.app;

test('the CI step runs the shard plan of its matrix shard with --test-list, not --shard', () => {
  const steps = app.steps.filter((s) => typeof s.run === 'string' && s.run.includes('test:e2e'));
  assert.equal(steps.length, 1);
  const [step] = steps;
  assert.equal(step.env.SHARD, '${{ matrix.shard }}');
  assert.equal(step.shell, 'bash');
  assert.match(step.run, /node scripts\/ci\/pw-shard-plan\.mjs "\$SHARD" > "\$list"/);
  assert.match(step.run, /test:e2e --test-list="\$list"/);
  assert.doesNotMatch(step.run, /--shard|--grep|--project|--last-failed|--only-changed/);
});

test('the real table spreads the shards of the matrix evenly, every listed spec on exactly one', () => {
  const count = app.strategy.matrix.shard.length;
  assert.deepEqual(app.strategy.matrix.shard, Array.from({ length: count }, (_, i) => `${i + 1}/${count}`));
  const listed = listFiles();
  const shards = plan(listed, table, count);
  assert.deepEqual(shards.flat().sort(), listed);
  const loads = shards.map((s) => load(s, table));
  const mean = loads.reduce((a, b) => a + b, 0) / count;
  assert.ok(Math.max(...loads) - Math.min(...loads) < mean * 0.1, `shard loads ${loads.join(', ')}`);
  const unknown = listed.filter((f) => table[f] === undefined);
  assert.ok(unknown.length <= listed.length / 5, `refresh pw-shard-timings.json, unmeasured: ${unknown.join(', ')}`);
});
