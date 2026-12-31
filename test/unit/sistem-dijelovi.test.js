// CI-SISTEM-DIJELOVI-WEB: the system pass runs in four parts at once. Every
// e2e/sistem/*.sistem.ts is in exactly one part, files that depend on each other stay
// together, and a step that checks one file's result runs in the part of that file.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseDocument } from 'yaml';

import { SCENARIOS } from '../../e2e/vs-run/vs-run-model.mjs';
import { PARTS, partFiles, specNames, splitProblems } from '../../scripts/ci/sistem-dijelovi.mjs';

const root = new URL('../../', import.meta.url);
const job = parseDocument(readFileSync(new URL('.github/workflows/sistem.yml', root), 'utf8'), { uniqueKeys: true }).toJS().jobs.sistem;
const stepOf = (name) => job.steps.find((s) => s.name === name);
const partOf = (file) => Object.keys(PARTS).find((part) => PARTS[part].includes(file));

test('every system spec file is in exactly one part', () => {
  assert.ok(specNames().length > 0);
  assert.deepEqual(splitProblems(specNames()), []);
});

test('a new file in no part, a file in two parts, a missing file and an empty part are found', () => {
  const parts = { '1/2': ['a', 'b'], '2/2': ['c'] };
  assert.deepEqual(splitProblems(['a', 'b', 'c'], parts), []);
  assert.deepEqual(splitProblems(['a', 'b', 'c', 'novi'], parts), ['novi.sistem.ts is in no part']);
  assert.deepEqual(splitProblems(['a', 'b', 'c'], { '1/2': ['a', 'b'], '2/2': ['b', 'c'] }), ['b.sistem.ts is in more than one part']);
  assert.deepEqual(splitProblems(['a', 'b'], parts), ['c.sistem.ts is listed but does not exist']);
  assert.deepEqual(splitProblems(['a'], { '1/2': ['a'], '2/2': [] }), ['part 2/2 has no file']);
});

test('a part runs only its files; without a part every file runs; anything else throws', () => {
  const parts = { '1/2': ['a'], '2/2': ['b'] };
  for (const whole of [undefined, '', '1/1']) assert.equal(partFiles(whole, ['a', 'b'], parts), '**/*.sistem.ts');
  assert.deepEqual(partFiles('2/2', ['a', 'b'], parts), ['**/b.sistem.ts']);
  assert.throws(() => partFiles('3/2', ['a', 'b'], parts), /SISTEM_DIO is "3\/2"/);
  assert.throws(() => partFiles('toString', ['a', 'b'], parts), /SISTEM_DIO/);
  // A part with a wrong split must not pass with fewer tests.
  assert.throws(() => partFiles('1/2', ['a', 'b', 'novi'], parts), /novi\.sistem\.ts is in no part/);
});

test('files that depend on each other are in one part, the submission before its reader', () => {
  const golden = PARTS[partOf('zlatni-put-1-student')];
  assert.ok(golden.includes('zlatni-put-2-mentor'), 'INT-04 reads the receipt of INT-03');
  assert.ok('zlatni-put-1-student.sistem.ts' < 'zlatni-put-2-mentor.sistem.ts', 'Playwright runs the files of a part by name');
  // vs-run.json is built from one report, so its five scenarios run together.
  for (const file of Object.keys(SCENARIOS)) assert.equal(partOf(file), partOf('vs1-prijava-spremi-osvjezi'), file);
});

test('sistem.yml runs exactly the parts of the list, one stack each, and none cancels another', () => {
  // ci:local runs a matrix of the one key `shard` once as 1/1; the names stay "sistem / sistem (1/4)".
  assert.deepEqual(job.strategy.matrix, { shard: Object.keys(PARTS) });
  assert.equal(job.strategy['fail-fast'], false);
  assert.equal(job.name, undefined);
  assert.equal(job.env.SISTEM_DIO, '${{ matrix.shard }}');
  const run = stepOf('pnpm test:sistem');
  assert.equal(run.run, 'pnpm test:sistem --reporter=list,json');
  assert.equal(run.if, undefined);
  assert.equal(run.env.SISTEM_DIO, undefined);
  assert.match(readFileSync(new URL('playwright.sistem.config.ts', root), 'utf8'), /^ {2}workers: 1,$/m);
});

test('a step that belongs to one part names the part that has its file', () => {
  const only = job.steps.filter((s) => /matrix\.shard/.test(String(s.if ?? ''))).map((s) => s.name);
  assert.deepEqual(only, ['Canonical server responses through the shipped client', 'Proračun brzine (CI-PERF-BUDZET)', 'Tablica i vs-run.json']);
  assert.equal(stepOf('Proračun brzine (CI-PERF-BUDZET)').if, `\${{ !cancelled() && matrix.shard == '${partOf('perf-budzet')}' }}`);
  assert.equal(stepOf('Proračun brzine (CI-PERF-BUDZET)')['continue-on-error'], undefined);
  assert.equal(stepOf('Tablica i vs-run.json').if, `\${{ always() && matrix.shard == '${partOf('vs1-prijava-spremi-osvjezi')}' }}`);
});

test('each part uploads an artifact of its own', () => {
  assert.equal(job.steps[0].run, 'echo "DIO=${SISTEM_DIO%%/*}" >> "$GITHUB_ENV"');
  const upload = job.steps.filter((s) => String(s.uses).startsWith('actions/upload-artifact@'));
  assert.equal(upload.length, 1);
  assert.equal(upload[0].with.name, 'sistem-${{ env.DIO }}');
  const numbers = Object.keys(PARTS).map((part) => part.split('/')[0]);
  assert.equal(new Set(numbers).size, numbers.length);
});

// The real runner: the parts together list the very tests of the whole pass, each once.
test('Playwright lists the same tests in the four parts as in one run', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'ductura-sistem-dijelovi-'));
  const list = async (part, i) => {
    const file = join(temp, `${i}.json`);
    // Rejects, and so fails the test, when Playwright exits with an error.
    await promisify(execFile)(process.execPath, [
      fileURLToPath(new URL('node_modules/@playwright/test/cli.js', root)),
      'test', '--list', '--reporter=json', '--config', 'playwright.sistem.config.ts',
    ], { cwd: root, env: { ...process.env, SISTEM_DIO: part, PLAYWRIGHT_JSON_OUTPUT_FILE: file }, timeout: 60_000 });
    const ids = [];
    const collect = (suite, path) => {
      for (const spec of suite.specs ?? []) ids.push([suite.file, ...path, spec.title].join(' › '));
      for (const child of suite.suites ?? []) collect(child, [...path, child.title]);
    };
    for (const suite of JSON.parse(readFileSync(file, 'utf8')).suites) collect(suite, []);
    return ids;
  };
  try {
    const [whole, ...parts] = await Promise.all(['', ...Object.keys(PARTS)].map(list));
    assert.ok(whole.length > 0);
    assert.deepEqual(parts.flat().sort(), whole.sort());
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

test('stack starts alongside installs and both services must be healthy before seeding', () => {
  const start = job.steps.find(s => s.run?.includes('docker compose up'));
  const ready = stepOf('Wait for server and simulator');
  const index = step => job.steps.indexOf(step);
  assert.ok(index(start) > index(stepOf('Install server')));
  assert.ok(index(start) < index(stepOf('Install Preloader')));
  assert.ok(index(ready) > index(stepOf('Browser system dependencies (browser cached)')));
  assert.ok(index(ready) < index(stepOf('Seed INT-04')));
  assert.match(start.run, /--wait postgres-main &&\s+exec node/);
  assert.match(ready.run, /kill -0 "\$STACK_PID"/);
  assert.match(ready.run, /health .*&&\s+curl .*openid-configuration/);
  assert.match(ready.run.trim(), /exit 1$/);
  for (const step of [start, ready]) {
    assert.equal(step.if, undefined);
    assert.equal(step['continue-on-error'], undefined);
  }
});
