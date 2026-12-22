// ARH-G1: scripts/server-contract-diff.mjs holds the web's contract extract to the server's openapi/v1.json.
// Synthetic operations only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { compare, firstDifference, referencedOperationIds, report } from '../../scripts/server-contract-diff.mjs';

const ok = { description: 'OK', content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'string' } } } } } };
const body = { type: 'object', required: ['name'], properties: { name: { type: 'string' } }, additionalProperties: false };

// The server spec: two operations the extract knows and one it does not.
const spec = (overrides = {}) => ({
  info: { version: '9.9.9' },
  paths: {
    '/api/v1/demo/items': {
      post: {
        operationId: 'demo.items.post',
        requestBody: { content: { 'application/json': { schema: overrides.body ?? body } } },
        responses: { 201: overrides.ok ?? ok, 422: { description: 'invalid' } },
      },
      get: { operationId: 'demo.items.get', responses: { 200: ok } },
    },
    '/api/v1/demo/extra': { get: { operationId: 'demo.extra.get', responses: { 200: ok } } },
  },
});
// The extract holds the request body schema itself and the 2xx responses only; key order differs on purpose.
const extract = () => ({
  'demo.items.post': { responses: { 201: ok }, body: { properties: body.properties, additionalProperties: false, required: ['name'], type: 'object' }, method: 'POST', path: '/api/v1/demo/items', errors: {} },
  'demo.items.get': { path: '/api/v1/demo/items', method: 'GET', responses: { 200: ok }, errors: {} },
});

test('equal operations pass; key order does not matter; a server-only operation is info', () => {
  const result = compare(extract(), spec(), ['demo.items.get']);
  assert.deepEqual(result.fail, []);
  assert.deepEqual(result.info, ['demo.extra.get']);
  assert.equal(report(result).at(-1), 'result: PASS');
});

test('a changed 2xx response fails, with where it differs', () => {
  const changed = { ...ok, content: { 'application/json': { schema: { type: 'object', properties: { id: { type: 'integer' } } } } } };
  const { fail } = compare(extract(), spec({ ok: changed }));
  assert.deepEqual(fail, [{ id: 'demo.items.post', reason: '2xx responses differ at /201/content/application~1json/schema/properties/id/type' }]);
});

test('a field only the server takes fails the request body', () => {
  const wider = { ...body, properties: { ...body.properties, note: { type: 'string' } } };
  const { fail } = compare(extract(), spec({ body: wider }));
  assert.deepEqual(fail, [{ id: 'demo.items.post', reason: 'request body differs at /properties/note (only on the server)' }]);
});

test('an operation of the extract missing on the server fails', () => {
  const routes = { ...extract(), 'demo.gone.delete': { path: '/api/v1/demo/gone', method: 'DELETE', responses: { 204: { description: 'gone' } } } };
  const result = compare(routes, spec());
  assert.deepEqual(result.fail, [{ id: 'demo.gone.delete', reason: 'missing on the server' }]);
  assert.equal(report(result).at(-1), 'result: FAIL (1)');
});

test('a moved route fails', () => {
  const routes = extract();
  routes['demo.items.get'] = { ...routes['demo.items.get'], path: '/api/v1/demo/things' };
  assert.deepEqual(compare(routes, spec()).fail, [
    { id: 'demo.items.get', reason: 'route GET /api/v1/demo/things is GET /api/v1/demo/items on the server' },
  ]);
});

test('an operation id the code names that the server lacks fails; one the server has passes', () => {
  const { fail } = compare(extract(), spec(), ['demo.extra.get', 'demo.unknown.post']);
  assert.deepEqual(fail, [{ id: 'demo.unknown.post', reason: "named in the web's code, missing on the server" }]);
});

test('firstDifference compares JSON values', () => {
  assert.equal(firstDifference({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] }), null);
  assert.equal(firstDifference({ a: [1, 2] }, { a: [1] }), '/a (length 2 != 1)');
  assert.equal(firstDifference({ a: 1 }, {}), '/a (only in the web\'s extract)');
  assert.equal(firstDifference(undefined, undefined), null);
  assert.equal(firstDifference(undefined, body), '/');
});

test('referenced ids come from code literals, never from tests, generated files or node_modules', () => {
  const root = mkdtempSync(join(tmpdir(), 'arh-g1-'));
  try {
    mkdirSync(join(root, 'src/a/node_modules/x'), { recursive: true });
    writeFileSync(join(root, 'src/a/call.ts'), 'api("demo.items.get", {}); const id = `demo.extra.get`; "not.an.id";');
    writeFileSync(join(root, 'src/a/call.test.ts'), 'api("demo.test-only.get", {});');
    writeFileSync(join(root, 'src/a/types.generated.ts'), '"demo.generated.post"');
    writeFileSync(join(root, 'src/a/node_modules/x/index.js'), '"demo.package.put"');
    assert.deepEqual(referencedOperationIds(root, ['src', 'missing']).sort(), ['demo.extra.get', 'demo.items.get']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the command exits 1 on a difference and prints the summary', () => {
  const dir = mkdtempSync(join(tmpdir(), 'arh-g1-'));
  try {
    const file = join(dir, 'v1.json');
    writeFileSync(file, JSON.stringify({ info: { version: '0.0.1' }, paths: {} }));
    const r = spawnSync(process.execPath, [new URL('../../scripts/server-contract-diff.mjs', import.meta.url).pathname, file], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^server-contract-diff: server API 0\.0\.1, web extract \d+ operation\(s\)$/m);
    assert.match(r.stdout, /^result: FAIL \(\d+\)$/m);
    assert.equal(spawnSync(process.execPath, [new URL('../../scripts/server-contract-diff.mjs', import.meta.url).pathname]).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
