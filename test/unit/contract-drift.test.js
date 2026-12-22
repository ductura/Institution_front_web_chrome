// The job contract-drift (ARH-G1): modes, attempts and what it prints. Which
// change gets which mode is in ci-ok.test.js, the comparison in server-contract-diff.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { PAUSES, SPEC_URL, annotation, check, download } from '../../scripts/ci/contract-drift.mjs';

const responses = (extra = {}) => ({
  200: { description: 'ok', content: { 'application/json': { schema: { type: 'object', required: ['id'], additionalProperties: false, properties: { id: { type: 'string' }, ...extra } } } } },
});
const route = { path: '/api/v1/demo', method: 'GET', responses: responses() };
const spec = (extra) => ({ info: { version: '1.0.0' }, paths: { '/api/v1/demo': { get: { operationId: 'demo.get', responses: responses(extra) } } } });
const run = (mode, load) => check({ mode, load, extract: () => ({ 'demo.get': route }), referencedIds: () => ['demo.get'] });
const same = async () => spec();
const broken = async () => spec({ added: { type: 'string' } });
const offline = async () => { throw new Error('no network'); };
const annotations = ({ lines }) => lines.filter((l) => l.startsWith('::'));

test('a matching contract passes in both modes without an annotation', async () => {
  for (const mode of ['strict', 'warn']) {
    const r = await run(mode, same);
    assert.equal(r.code, 0);
    assert.deepEqual(annotations(r), []);
    assert.equal(r.lines.at(-1), 'result: PASS');
  }
});

test('strict: a break fails, names the operation and says how to refresh the extract', async () => {
  const r = await run('strict', broken);
  assert.equal(r.code, 1);
  const [only, ...more] = annotations(r);
  assert.deepEqual(more, []);
  assert.match(only, /^::error title=[^:]+::demo\.get: the web does not accept the response 200 /);
  assert.match(only, /migration-contracts\.generated\.json.*openapi\/v1\.json/);
  assert.match(only, /scripts\/replay-contracts\.mjs/);
});

test('warn: the same break is a warning with the same facts, and passes', async () => {
  const r = await run('warn', broken);
  assert.equal(r.code, 0);
  const [only, ...more] = annotations(r);
  assert.deepEqual(more, []);
  assert.match(only, /^::warning title=[^:]+::demo\.get: the web does not accept the response 200 /);
  assert.match(only, /openapi\/v1\.json/);
  assert.ok(r.lines.some((l) => l.startsWith('FAIL demo.get: ')), 'the log keeps the full report');
});

test('a check that cannot finish fails in strict and warns in warn, never silently', async () => {
  const throwing = { extract: () => { throw new Error('bad extract'); }, referencedIds: () => [], load: same };
  for (const [mode, code, level] of [['strict', 1, 'error'], ['warn', 0, 'warning']]) {
    const down = await run(mode, offline);
    assert.equal(down.code, code);
    assert.match(annotations(down).join('\n'), new RegExp(`^::${level} title=Web contract not checked::.*no network$`));
    const bad = await check({ mode, ...throwing });
    assert.equal(bad.code, code);
    assert.match(annotations(bad).join('\n'), new RegExp(`^::${level} .*bad extract$`));
  }
});

test('only the literal warn is lenient', async () => {
  for (const mode of [undefined, '', 'false', 'Warn', 'warn ']) assert.equal((await run(mode, broken)).code, 1, String(mode));
});

const answer = (body, status = 200) => ({ ok: status < 400, status, text: async () => body });
const attempts = (answers) => {
  const urls = [];
  const waits = [];
  const fetch = async (url) => {
    const next = answers[urls.length];
    urls.push(url);
    if (next instanceof Error) throw next;
    return next;
  };
  return { urls, waits, options: { fetch, sleep: async (ms) => { waits.push(ms); } } };
};

test('download reads the public spec of the server main', async () => {
  assert.equal(SPEC_URL, 'https://raw.githubusercontent.com/ductura/Institution_server/main/openapi/v1.json');
  const a = attempts([answer(JSON.stringify(spec()))]);
  assert.deepEqual(await download(a.options), spec());
  assert.deepEqual(a.urls, [SPEC_URL]);
  assert.deepEqual(a.waits, []);
});

test('download succeeds on the third attempt, with a pause before each repeat', async () => {
  const a = attempts([new Error('reset'), answer('busy', 503), answer(JSON.stringify(spec()))]);
  assert.deepEqual(await download(a.options), spec());
  assert.equal(a.urls.length, 3);
  assert.deepEqual(a.waits, PAUSES);
  assert.ok(PAUSES.every((ms) => ms > 0));
});

test('download gives up after three attempts and says why each failed', async () => {
  const a = attempts([answer('', 404), answer('<html>'), answer('{"paths":{}}'), answer(JSON.stringify(spec()))]);
  await assert.rejects(download(a.options), /attempt 1: HTTP 404; attempt 2: .*JSON.*; attempt 3: the answer has no paths/);
  assert.equal(a.urls.length, 3);
});

test('an annotation stays one line', () => {
  assert.equal(annotation('warning', 't', '50%\r\nb'), '::warning title=t::50%25%0D%0Ab');
});
