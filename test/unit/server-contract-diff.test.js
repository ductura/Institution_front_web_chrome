// ARH-G1: scripts/server-contract-diff.mjs holds the web's contract extract to the server's openapi/v1.json.
// It fails on what breaks a call the code names, and only prints the rest. Synthetic operations only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { accepts } from '../../scripts/schema-accepts.mjs';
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

const NAMED = ['demo.items.post', 'demo.items.get'];
const json = (schema) => ({ description: 'OK', content: { 'application/json': { schema } } });
const closed = (properties, required = Object.keys(properties)) => ({ type: 'object', required, properties, additionalProperties: false });
const str = { type: 'string' };
/** The result for one named GET whose extract response is `web` and server response is `server`. */
const response = (web, server, ids = ['demo.one.get']) => compare(
  { 'demo.one.get': { path: '/api/v1/demo/one', method: 'GET', responses: { 200: json(web) } } },
  { paths: { '/api/v1/demo/one': { get: { operationId: 'demo.one.get', responses: { 200: json(server) } } } } },
  ids,
);
const reasons = (list) => list.map((x) => x.reason);

test('a changed type in a 2xx response fails, with where it differs', () => {
  const { fail } = compare(extract(), spec({ ok: json({ type: 'object', properties: { id: { type: 'integer' } } }) }), NAMED);
  assert.equal(fail.length, 1);
  assert.equal(fail[0].id, 'demo.items.post');
  assert.match(fail[0].reason, /^the web does not accept the response 201 at \/properties\/id: type integer is not accepted/);
});

test('a new response field fails where the web\'s schema is closed', () => {
  const { fail } = response(closed({ id: str }), closed({ id: str, note: str }));
  assert.deepEqual(reasons(fail), ['the web does not accept the response 200 at /properties/note: unknown field']);
});

test('a response field the server may leave out fails when the web requires it, and is drift when it does not', () => {
  assert.equal(response(closed({ id: str, note: str }), closed({ id: str, note: str }, ['id'])).fail.length, 1);
  const { fail, drift } = response(closed({ id: str, note: str }, ['id']), closed({ id: str }));
  assert.deepEqual(fail, []);
  assert.equal(drift.length, 1);
  assert.match(drift[0].reason, /^2xx responses differ at .*note/);
});

test('a new value of a choice in a response fails; one the server no longer sends is drift', () => {
  const e = (...values) => closed({ state: { anyOf: values.map((v) => ({ type: 'string', const: v })) } });
  assert.equal(response(e('a', 'b'), e('a', 'b', 'c')).fail.length, 1);
  const fewer = response(e('a', 'b'), e('a'));
  assert.deepEqual([fewer.fail.length, fewer.drift.length], [0, 1]);
});

test('a new 2xx status, a lost body and a new content type fail', () => {
  const at = (web, server) => reasons(compare(
    { 'demo.one.get': { path: '/one', method: 'GET', responses: web } },
    { paths: { '/one': { get: { operationId: 'demo.one.get', responses: server } } } },
    ['demo.one.get'],
  ).fail);
  assert.deepEqual(at({ 200: ok }, { 200: ok, 202: ok }), ['the web does not know the response 202']);
  assert.deepEqual(at({ 200: ok }, { 200: { description: 'OK' } }), ['the response 200 no longer has a body']);
  assert.deepEqual(at({ 200: ok }, { 200: { content: { ...ok.content, 'text/csv': {} } } }), ['the web does not know text/csv in the response 200']);
  assert.deepEqual(at({ 200: ok, 204: { description: 'none' } }, { 200: ok }), [], 'a status the server no longer sends breaks nothing');
});

test('a description only is drift', () => {
  const { fail, drift } = response(closed({ id: str }), closed({ id: { ...str, description: 'new text' } }));
  assert.deepEqual([fail.length, drift.length], [0, 1]);
});

test('a new optional request field is drift, a new required one fails', () => {
  const wider = { ...body, properties: { ...body.properties, note: str } };
  const optional = compare(extract(), spec({ body: wider }), NAMED);
  assert.deepEqual(optional.fail, []);
  assert.deepEqual(optional.drift, [{ id: 'demo.items.post', reason: 'request body differs at /properties/note (only on the server)' }]);
  assert.equal(report(optional).at(-1), 'result: PASS (1 drift)');
  const required = compare(extract(), spec({ body: { ...wider, required: ['name', 'note'] } }), NAMED);
  assert.equal(required.fail.length, 1);
  assert.match(required.fail[0].reason, /^the server does not accept the web's request body at .*note is required but may be missing/);
});

test('a request field the server no longer takes fails', () => {
  const { fail } = compare(extract(), spec({ body: { type: 'object', properties: {}, additionalProperties: false } }), NAMED);
  assert.deepEqual(reasons(fail), ["the server does not accept the web's request body at /properties/name: unknown field"]);
});

test('a request body on one side only: required by the server or sent by the web fails', () => {
  const one = (routeBody, requestBody) => reasons(compare(
    { 'demo.one.post': { path: '/one', method: 'POST', body: routeBody, responses: {} } },
    { paths: { '/one': { post: { operationId: 'demo.one.post', requestBody, responses: {} } } } },
    ['demo.one.post'],
  ).fail);
  const content = { 'application/json': { schema: body } };
  assert.deepEqual(one(undefined, { required: true, content }), ['the server requires a request body the extract does not have']);
  assert.deepEqual(one(undefined, { content }), []);
  assert.deepEqual(one(body, undefined), ['the server takes no JSON request body']);
});

test('path and query parameters are compared as a request', () => {
  const one = (query, parameters) => reasons(compare(
    { 'demo.one.get': { path: '/one', method: 'GET', query, responses: {} } },
    { paths: { '/one': { get: { operationId: 'demo.one.get', parameters, responses: {} } } } },
    ['demo.one.get'],
  ).fail);
  const page = { name: 'page', in: 'query', schema: str };
  assert.deepEqual(one(closed({ page: str }, []), [page]), []);
  assert.deepEqual(one(undefined, [page]), [], 'a new optional parameter breaks nothing');
  assert.equal(one(undefined, [{ ...page, required: true }]).length, 1);
  assert.equal(one(closed({ page: str }, []), []).length, 1, 'the server no longer takes it');
  assert.equal(one(undefined, [{ name: 'id', in: 'path', required: true, schema: str }]).length, 1);
});

test('an operation missing on the server fails when the code names it, else it is drift', () => {
  const routes = { ...extract(), 'demo.gone.delete': { path: '/api/v1/demo/gone', method: 'DELETE', responses: { 204: { description: 'gone' } } } };
  const named = compare(routes, spec(), [...NAMED, 'demo.gone.delete']);
  assert.deepEqual(named.fail, [{ id: 'demo.gone.delete', reason: 'missing on the server' }]);
  assert.equal(report(named).at(-1), 'result: FAIL (1)');
  assert.match(report(named).at(-2), /^fix: refresh these operations in the extract/);
  const unnamed = compare(routes, spec(), NAMED);
  assert.deepEqual(unnamed.fail, []);
  assert.deepEqual(unnamed.drift, [{ id: 'demo.gone.delete', reason: 'missing on the server (no code names it)' }]);
});

test('a moved route fails', () => {
  const routes = extract();
  routes['demo.items.get'] = { ...routes['demo.items.get'], path: '/api/v1/demo/things' };
  assert.deepEqual(compare(routes, spec(), NAMED).fail, [
    { id: 'demo.items.get', reason: 'route GET /api/v1/demo/things is GET /api/v1/demo/items on the server' },
  ]);
});

test('an operation id the code names that the server lacks fails; one the server has passes', () => {
  const { fail } = compare(extract(), spec(), ['demo.extra.get', 'demo.unknown.post']);
  assert.deepEqual(fail, [{ id: 'demo.unknown.post', reason: "named in the web's code, missing on the server" }]);
});

const yes = (wide, narrow) => assert.equal(accepts(wide, narrow), null);
const no = (wide, narrow, why) => assert.match(accepts(wide, narrow) ?? 'accepted', why);

test('accepts: types, null and boolean', () => {
  yes({}, str);
  no(str, {}, /^\/: /);
  yes({ type: 'number' }, { type: 'integer' });
  no({ type: 'integer' }, { type: 'number' }, /type number is not accepted/);
  yes({ type: 'null' }, { type: 'null' });
  yes({ type: 'boolean' }, { type: 'boolean' });
  yes({ type: ['string', 'null'] }, { anyOf: [str, { type: 'null' }] });
  yes({ anyOf: [str, { type: 'null' }] }, { type: ['string', 'null'] });
  no(str, { type: ['string', 'null'] }, /type null is not accepted/);
});

test('accepts: const, choices, bounds, pattern, items and records', () => {
  yes({ anyOf: [{ const: 'a' }, { const: 'b' }] }, { const: 'a' });
  no({ anyOf: [{ const: 'a' }, { const: 'b' }] }, { const: 'c' }, /./);
  no({ const: 'a' }, str, /only "a" is accepted/);
  yes({ type: 'string', maxLength: 10 }, { type: 'string', maxLength: 5 });
  no({ type: 'string', maxLength: 5 }, { type: 'string', maxLength: 10 }, /maxLength 10 is not within 5/);
  no({ type: 'integer', minimum: 1 }, { type: 'integer' }, /minimum|range/);
  yes({ type: 'string', pattern: '^a$' }, { type: 'string', pattern: '^a$' });
  no({ type: 'string', pattern: '^a$' }, { type: 'string', pattern: '^b$' }, /pattern/);
  yes({ type: 'array', items: str }, { type: 'array', items: { const: 'a' } });
  no({ type: 'array', items: str }, { type: 'array', items: { type: 'integer' } }, /^\/items: type integer/);
  const record = (v) => ({ type: 'object', additionalProperties: v });
  yes(record(str), record(str));
  no(record(str), record({ type: 'integer' }), /type integer is not accepted/);
  no(closed({ id: str }), { type: 'object', required: ['id'], properties: { id: str } }, /./);
});

test('accepts: a keyword it does not know is a no, never a silent yes', () => {
  no({ type: 'string', madeUp: 1 }, str, /cannot compare the keyword madeUp/);
  no(str, { type: 'string', madeUp: 1 }, /cannot compare the keyword madeUp/);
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
