// CI-BRZ-WEB-SHARD: the shards of the CI job `app` split the spec files by
// measured time (scripts/ci/pw-shard-plan.mjs, pw-shard-timings.json), and
// every spec file still runs, on exactly one shard. CI-BRZ-WEB-SHARD-12: a
// file heavier than one shard's share is split into its tests, and every test
// of it runs, on exactly one shard.
import { matrix, impact } from '../../scripts/ci/ci-impact.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import {
  FILE_OVERHEAD_MS,
  SEP,
  TIMINGS,
  filesOfReport,
  listReport,
  parseShard,
  plan,
  readRun,
  splittable,
  testsOfReport,
  timingsOfLog,
  timingsOfRuns,
} from '../../scripts/ci/pw-shard-plan.mjs';
import { stripStamps, tableOf } from '../../scripts/ci/pw-shard-refresh.mjs';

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

test('two unmeasured files do not concentrate on the same comparable shard', () => {
  const measured = { b: 100, c: 100, d: 100, e: 200 };
  const input = ['a1', 'a2', ...Object.keys(measured)];
  const shards = plan(input, measured, 2);
  assert.deepEqual(shards.map((s) => s.filter((f) => f.startsWith('a')).length), [1, 1]);
  assert.deepEqual(shards.flat().sort(), input);
  assert.deepEqual(plan([...input].reverse(), measured, 2), shards);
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

const screens = 'e2e/a11y/screens.spec.ts';
const screenTests = Array.from({ length: 40 }, (_, i) => [`screen ${String(i).padStart(2, '0')}: axe`]);
// Every test a shard runs, as file plus title path: a whole file is all its tests.
const testsOf = (shards, tests) =>
  shards.flat().flatMap((u) => {
    const [f, ...path] = u.split(SEP);
    return path.length ? [u] : (tests[f] ?? [['(whole file)']]).map((t) => [f, ...t].join(SEP));
  });

test('a file heavier than one shard is split into its tests, each on exactly one shard', () => {
  const heavy = { ...timings, [screens]: 2_000_000 };
  const tests = { [screens]: screenTests };
  for (const count of [6, 12]) {
    const shards = plan([...files, screens], heavy, count, tests);
    const units = shards.flat();
    assert.equal(units.includes(screens), false, 'not also listed whole');
    const split = units.filter((u) => u.startsWith(screens + SEP)).sort();
    assert.deepEqual(split, screenTests.map((t) => [screens, ...t].join(SEP)).sort());
    assert.deepEqual(testsOf(shards, tests).sort(), [...files.map((f) => [f, '(whole file)'].join(SEP)), ...split].sort());
    assert.ok(shards.every((s) => s.some((u) => u.startsWith(screens + SEP))), 'its tests spread over every shard');
  }
  assert.deepEqual(plan([...files, screens], heavy, 1, tests)[0], [...files, screens].sort(), '1/1 never splits (ci:local)');
  const light = plan([...files, screens], timings, 6, tests);
  assert.ok(light.flat().includes(screens), 'a file lighter than one shard stays whole');
  assert.deepEqual(plan([...files, screens], heavy, 6), plan([...files, screens], heavy, 6, {}), 'no titles: stays whole');
});

test('a spec below a full shard but above a worker share is spread without duplicates', () => {
  const files = [screens, 'a', 'b', 'c', 'd'];
  const times = { [screens]: 6000, a: 3000, b: 3000, c: 3000, d: 3000 };
  const tests = { [screens]: screenTests };
  const shards = plan(files, times, 2, tests);
  assert.ok(shards.every(group => group.some(line => line.startsWith(screens + SEP))));
  assert.deepEqual(testsOf(shards, tests).sort(), testsOf([files], tests).sort());
  assert.deepEqual(plan(files, times, 1, tests), [[...files].sort()]);
});

test('spread a long spec even below a worker share, preserving local and ambiguous lists', () => {
  const files = ['typing', 'other'];
  const times = { typing: 170_000, other: 1_200_000 };
  const tests = { typing: [['short'], ['long']] };
  const groups = plan(files, times, 2, tests);
  assert.ok(!groups.flat().includes('typing'));
  assert.deepEqual(testsOf(groups, tests).sort(), testsOf([files], tests).sort());
  assert.deepEqual(plan(files, times, 1, tests), [['other', 'typing']]);
  assert.ok(plan(files, times, 2, { typing: [['a'], ['a', 'b']] }).flat().includes('typing'));
});

test('a split needs titles a test list names one test each by, otherwise the file stays whole', () => {
  assert.deepEqual(splittable([['b'], ['a', 'x'], ['a', 'y']]), ['a › x', 'a › y', 'b']);
  for (const bad of [
    undefined,
    [['only one']],
    [['a'], ['a']],
    [['a'], ['a', 'b']],
    [['a › b'], ['c']],
    [['a > b'], ['c']],
    [[' a'], ['b']],
    [[''], ['b']],
    [[], ['b']],
    [['a'], [7]],
  ]) {
    assert.equal(splittable(bad), null, JSON.stringify(bad));
    const heavy = { ...timings, [screens]: 2_000_000 };
    assert.ok(plan([...files, screens], heavy, 6, { [screens]: bad }).flat().includes(screens));
  }
});

test('title paths of a --list report: describe titles, then the test title, per file', () => {
  const report = {
    suites: [
      {
        title: 'e2e\\a.spec.ts',
        file: 'e2e\\a.spec.ts',
        specs: [{ title: 'top', file: 'e2e/a.spec.ts' }],
        suites: [{ title: 'D', file: 'e2e/a.spec.ts', specs: [{ title: 'inner', file: 'e2e/a.spec.ts' }], suites: [] }],
      },
    ],
  };
  assert.deepEqual(testsOfReport(report), { 'e2e/a.spec.ts': [['top'], ['D', 'inner']] });
  assert.throws(() => testsOfReport({ ...report, errors: [{ message: 'SyntaxError' }] }), /SyntaxError/);
});

test('timings of several runs are the mean per file, not the sum', () => {
  const line = (f, s) => `  ✓    1 [chromium] › ${f}:1:1 › t (${s}s)`;
  const runs = [[line('e2e/a.spec.ts', 10), line('e2e/b.spec.ts', 4)].join('\n'), line('e2e/a.spec.ts', 20)];
  assert.deepEqual(timingsOfRuns(runs), { 'e2e/a.spec.ts': 15_000, 'e2e/b.spec.ts': 4000 });
  const dir = mkdtempSync(join(tmpdir(), 'pw-shard-'));
  try {
    writeFileSync(join(dir, '2.log'), line('e2e/b.spec.ts', 1));
    writeFileSync(join(dir, '1.log'), line('e2e/a.spec.ts', 2));
    assert.deepEqual(timingsOfLog(readRun(dir)), { 'e2e/a.spec.ts': 2000, 'e2e/b.spec.ts': 1000 }, 'a run is every log of its directory');
    assert.deepEqual(timingsOfLog(readRun(join(dir, '1.log'))), { 'e2e/a.spec.ts': 2000 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const stamped = '2026-12-12T04:01:02.1234567Z   ✓    1 [chromium] › e2e/a.spec.ts:1:1 › t (3s)';
  assert.equal(stripStamps(stamped), '  ✓    1 [chromium] › e2e/a.spec.ts:1:1 › t (3s)');
  assert.equal(stripStamps('\x1b[32m  ✓\x1b[39m    1 [chromium] › e2e/a.spec.ts:1:1 › t (3s)'), '  ✓    1 [chromium] › e2e/a.spec.ts:1:1 › t (3s)', 'without colours');
  assert.deepEqual(tableOf([stamped, line('e2e/gone.spec.ts', 1)], ['e2e/a.spec.ts']), { 'e2e/a.spec.ts': 3000 }, 'only files listed now');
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

test('all supported matrices and smaller plans spread every listed test exactly once', () => {
  assert.equal(app.strategy.matrix.shard, '${{ fromJSON(needs.changes.outputs.shards) }}');
  assert.equal(workflow.jobs.changes.outputs.shards, '${{ steps.impact.outputs.shards }}');
  assert.equal(app.strategy['fail-fast'], "${{ github.event_name == 'pull_request' && !startsWith(github.head_ref, 'vlak/') && !startsWith(github.head_ref, 'claude/arh-vlak-') }}");
  const report = listReport();
  const listed = filesOfReport(report);
  const tests = testsOfReport(report);
  assert.deepEqual(matrix(), Array.from({ length: 24 }, (_, i) => (i + 1) + '/24'));
  for (const count of [12, 16, 20, 24, 28, 32, 36]) {
    const shards = plan(listed, table, count, tests);
    const all = Object.entries(tests).flatMap(([f, ts]) => ts.map((t) => [f, ...t].join(SEP)));
    assert.deepEqual(testsOf(shards, tests).sort(), all.sort(), 'every listed test once, none twice');
    const cost = (u) => {
      const f = u.split(SEP)[0];
      return ((table[f] ?? 0) + FILE_OVERHEAD_MS) / (u === f ? 1 : tests[f].length);
    };
    const loads = shards.map((s) => s.reduce((sum, u) => sum + cost(u), 0));
    const mean = loads.reduce((a, b) => a + b, 0) / count;
    assert.ok(Math.max(...loads) - Math.min(...loads) < mean * 0.1, `shard loads ${loads.join(', ')}`);
  }
  const unknown = listed.filter((f) => table[f] === undefined);
  assert.ok(unknown.length <= listed.length / 5, `refresh pw-shard-timings.json, unmeasured: ${unknown.join(', ')}`);
});

test('unmeasured files share the uncertainty without overloading an already slow shard', () => {
  const listed = ['a', 'b', 'c', 'y', 'z'];
  const unknownCounts = (a) => plan(listed, { a, y: 500, z: 500 }, 2)
    .map((s) => s.filter((f) => f === 'b' || f === 'c').length);
  assert.deepEqual(unknownCounts(700), [1, 1]);
  assert.deepEqual(unknownCounts(3500), [0, 2]);
});

test('impact unions features, includes new files and falls back on unknown or shared inputs', () => {
  const files = ['e2e/student-home.spec.ts', 'e2e/editor-save.spec.ts', 'e2e/new.spec.ts', 'e2e/auth.spec.ts'];
  const times = Object.fromEntries(files.filter(f => !f.includes('new')).map(f => [f, 100]));
  const student = 'src/components/student/MyAssignments.tsx';
  const select = (...paths) => impact(paths, files, times).selected;
  assert.deepEqual(select(student), [files[0], files[2]]);
  assert.deepEqual(select(student, 'packages/editor-core/src/foo.ts'), files.slice(0, 3));
  assert.deepEqual(select('packages/app/' + files[3]), files.slice(2));
  assert.deepEqual(select(), files);
  for (const p of ['pnpm-lock.yaml', 'other', 'src/middleware.ts', 'packages/ui/button.tsx']) {
    assert.deepEqual(select(student, p), files);
  }
});
