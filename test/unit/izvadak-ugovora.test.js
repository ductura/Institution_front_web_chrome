import test from "node:test";
import assert from "node:assert/strict";

const load = () => import("../../scripts/izvadak-ugovora.mjs");

const answer = { type: "object", additionalProperties: false, required: ["id"], properties: { id: { anyOf: [{ type: "string" }, { type: "null" }] } } };
const openapi = {
  info: { version: "9.9.9" },
  paths: {
    "/api/v1/ogledni/{documentId}": {
      get: {
        operationId: "work.ogledni.get",
        parameters: [{ name: "documentId", in: "path", required: true, schema: { type: "string" } }],
        responses: { 200: { content: { "application/json": { schema: answer } } }, 404: {} },
        "x-errors": [{ status: 503, code: "unavailable" }, { status: 404, code: "not_found" }],
      },
    },
  },
};
const files = { routes: '{\n  "a": {}\n}\n', types: "export type MigrationOperations = {\n};\n", vectors: "[\n  {}\n]\n" };
const source = {
  openapi, operationId: "work.ogledni.get", commit: "0123456789abcdef", label: "OGLED-1",
  vectors: { vectors: [{ name: "found", kind: "success", request: {}, response: { status: 200, body: { id: null } } }] },
};

test("adds the operation to the three files and names its source", async () => {
  const { addOperation } = await load();
  const next = addOperation(files, source);
  const routes = JSON.parse(next.routes);
  assert.deepEqual(Object.keys(routes), ["a", "work.ogledni.get"]);
  assert.deepEqual(routes["work.ogledni.get"].errors, { 404: ["not_found"], 503: ["unavailable"] });
  assert.deepEqual(Object.keys(routes["work.ogledni.get"].responses), ["200"]);
  assert.match(next.types, /^\/\/ OGLED-1: work\.ogledni\.get from Institution_server 01234567 \(API 9\.9\.9\)\.\n/);
  assert.match(next.types, /body: \{ "id": string \| null \}/);
  assert.match(next.types, /errorCode: "not_found" \| "unavailable";\n {2}\};\n\};\n$/);
  assert.deepEqual(JSON.parse(next.vectors)[1], { route: "work.ogledni.get", name: "found", request: {}, response: { status: 200, body: { id: null } } });
});

for (const method of ["put", "post"]) test(`takes the JSON body of a ${method.toUpperCase()}`, async () => {
  const { entryOf, addOperation } = await load();
  const id = `work.ogledni.${method}`;
  const operation = { ...openapi.paths["/api/v1/ogledni/{documentId}"].get, operationId: id, requestBody: { content: { "application/json": { schema: answer } } } };
  const both = { ...openapi, paths: { "/api/v1/ogledni/{documentId}": { [method]: operation } } };
  assert.equal(entryOf(both, id).method, method.toUpperCase());
  assert.match(addOperation(files, { ...source, openapi: both, operationId: id }).types, /body: \{ "id": string \| null \};\n {4}success/);
});

test("refuses a second addition, an unknown operation and a schema it cannot type", async () => {
  const { addOperation, typeOf } = await load();
  assert.throws(() => addOperation({ ...files, routes: addOperation(files, source).routes }, source), /already/);
  assert.throws(() => addOperation(files, { ...source, operationId: "work.nema.get" }), /not in openapi/);
  assert.throws(() => typeOf({ type: "object" }), /unsupported schema/);
});

test("keeps all outcomes of a conditional read, including the 304 headers", async () => {
  const { addOperation } = await load();
  const copy = structuredClone(source);
  const responses = Object.values(copy.openapi.paths)[0].get.responses;
  responses[204] = {};
  responses[304] = { headers: { etag: {} } };
  const next = addOperation(files, copy);
  assert.deepEqual(Object.keys(JSON.parse(next.routes)[source.operationId].responses), ["200", "204", "304"]);
  assert.match(next.types, /status: 200;.* \| \{ status: 204; body: undefined;.* \| \{ status: 304; body: undefined; headers: \{ "etag"\?: string/);
});

test("supports a path-only DELETE without a response document", async () => {
  const { addOperation } = await load();
  const copy = structuredClone(source);
  const path = Object.values(copy.openapi.paths)[0];
  path.delete = { ...path.get, responses: { 204: {} } };
  delete path.get;
  const next = addOperation(files, copy);
  assert.equal(JSON.parse(next.routes)[source.operationId].method, "DELETE");
  assert.match(next.types, /status: 204; body: undefined/);
});
