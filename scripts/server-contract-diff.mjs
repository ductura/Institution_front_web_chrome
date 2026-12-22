// ARH-G1: does the web's hand-kept contract extract still match the server?
// node scripts/server-contract-diff.mjs <Institution_server>/openapi/v1.json
//
// src/client/api.ts calls the server through @ductura/contracts and the extract
// src/client/migration-contracts.generated.json (refreshed by hand, see
// scripts/replay-contracts.mjs). It checks every request and every response
// against the extract with closed schemas, so a stale extract turns a call that
// worked into the outcome "unexpected". Nothing else holds the extract to the
// server, so this compares the two and separates what breaks from what differs:
//   FAIL  an operation the web's code names, when the exchange can fail: the
//         server lacks or moved it, it no longer accepts what the web may send,
//         or it may send what the web does not accept (also a new field);
//   DRIFT any other difference: an optional request field the web does not know
//         yet, a response field the server no longer sends, a description, or
//         an operation of the extract that no code names;
//   INFO  an operation the server has and the extract does not (the package
//         may carry it, or the web does not call it yet).
// Exit 1 on any FAIL; DRIFT and INFO never fail. "Accepts" is decided by
// scripts/schema-accepts.mjs, which answers no when it cannot tell. Error
// responses and response headers are not compared. For profile.me.get and
// messages.conversations.* the client accepts a little more than the extract
// (currentResponseSchema and conversationResponse in src/client/api.ts, both to
// be removed once the extract has those fields). This does not follow them, so
// such a field fails here until the extract is refreshed.
// CI runs this through scripts/ci/contract-drift.mjs.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { accepts, pointer } from "./schema-accepts.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const EXTRACT = "src/client/migration-contracts.generated.json";
/** How to repair a FAIL, for whoever reads the log. */
export const FIX =
  `refresh these operations in the extract: in ${EXTRACT} take method, path, params, query, body and 2xx responses from openapi/v1.json of Institution_server main, ` +
  "then the same operations in migration-contract-types.generated.ts and migration-contract-vectors.generated.json, and the code that uses them. " +
  "For a POST route that is already in the extract and has only path parameters, run: node scripts/replay-contracts.mjs ../Institution_server <operation id>";
// Code that may name an operation id; tests, generated declarations and installed packages are not the web's calls.
const CODE_DIRS = ["src", "packages"];
const SKIP_DIR = new Set(["node_modules", ".next", "dist", "build", "coverage", "test-results"]);
const CODE_FILE = /\.(?:ts|tsx|js|mjs|cjs)$/;
const NOT_CODE = /\.(?:test|spec)\.|\.generated\.|\.d\.ts$/;
// An operation id as a string literal: dotted lower-case segments ending in the HTTP method.
const OPERATION_ID = /["'`]([a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+\.(?:get|post|put|patch|delete))["'`]/g;

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);

/** Where two JSON values first differ, as a JSON pointer; null when they are equal. */
export function firstDifference(a, b, at = "") {
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return `${at || "/"} (length ${a.length} != ${b.length})`;
    for (let i = 0; i < a.length; i++) {
      const d = firstDifference(a[i], b[i], `${at}/${i}`);
      if (d !== null) return d;
    }
    return null;
  }
  if (isObject(a) && isObject(b)) {
    for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
      const where = pointer(at, key);
      if (!Object.hasOwn(b, key)) return `${where} (only in the web's extract)`;
      if (!Object.hasOwn(a, key)) return `${where} (only on the server)`;
      const d = firstDifference(a[key], b[key], where);
      if (d !== null) return d;
    }
    return null;
  }
  return Object.is(a, b) ? null : at || "/";
}

/** Parameters of one place (path or query) as the object schema the extract keeps; undefined when there are none. */
function parameterSchema(parameters, place) {
  const mine = parameters.filter((p) => p.in === place);
  if (mine.length === 0) return undefined;
  return {
    type: "object",
    required: mine.filter((p) => p.required === true).map((p) => p.name),
    properties: Object.fromEntries(mine.map((p) => [p.name, p.schema ?? {}])),
    additionalProperties: false,
  };
}

/** The server's operations by operationId: method, path, parameters, JSON body schema and 2xx responses. */
export function serverOperations(spec) {
  const ops = new Map();
  for (const [path, methods] of Object.entries(spec?.paths ?? {})) {
    for (const [method, op] of Object.entries(methods ?? {})) {
      if (!isObject(op) || typeof op.operationId !== "string") continue;
      const parameters = [...(Array.isArray(methods.parameters) ? methods.parameters : []), ...(op.parameters ?? [])];
      ops.set(op.operationId, {
        path,
        method: method.toUpperCase(),
        params: parameterSchema(parameters, "path"),
        query: parameterSchema(parameters, "query"),
        body: op.requestBody?.content?.["application/json"]?.schema,
        bodyRequired: op.requestBody?.required === true,
        responses: Object.fromEntries(Object.entries(op.responses ?? {}).filter(([status]) => status.startsWith("2"))),
      });
    }
  }
  return ops;
}

const NOTHING = { type: "object", properties: {}, additionalProperties: false };

/** Why a request the web may send is not accepted by the server; null when it always is. */
function requestBreaks(route, op) {
  for (const part of ["params", "query"]) {
    const reason = accepts(op[part] ?? NOTHING, route[part] ?? NOTHING);
    if (reason !== null) return `the server does not accept the web's ${part} at ${reason}`;
  }
  if (route.body === undefined) return op.body !== undefined && op.bodyRequired ? "the server requires a request body the extract does not have" : null;
  if (op.body === undefined) return "the server takes no JSON request body";
  const reason = accepts(op.body, route.body);
  return reason === null ? null : `the server does not accept the web's request body at ${reason}`;
}

/** Why a 2xx response the server may send is not accepted by the web; null when it always is. */
function responseBreaks(route, op) {
  for (const [status, response] of Object.entries(op.responses)) {
    const known = route.responses?.[status];
    if (known === undefined) return `the web does not know the response ${status}`;
    const sent = Object.keys(response.content ?? {});
    const read = Object.keys(known.content ?? {});
    if (sent.length === 0 && read.length > 0) return `the response ${status} no longer has a body`;
    for (const type of sent) {
      if (!read.includes(type)) return `the web does not know ${type} in the response ${status}`;
      const reason = accepts(known.content[type].schema, response.content[type].schema);
      if (reason !== null) return `the web does not accept the response ${status} at ${reason}`;
    }
  }
  return null;
}

/**
 * Compares the extract (operationId -> route) and the operation ids the code names with the server's spec.
 * Returns { fail: [{ id, reason }], drift: [{ id, reason }], info: [id], referenced: n }.
 */
export function compare(extract, spec, referencedIds = []) {
  const server = serverOperations(spec);
  const referenced = [...new Set(referencedIds)].sort();
  const named = new Set(referenced);
  const fail = [];
  const drift = [];
  for (const [id, route] of Object.entries(extract)) {
    const op = server.get(id);
    const breaks = [];
    if (op === undefined) breaks.push("missing on the server");
    else if (op.method !== route.method || op.path !== route.path) {
      breaks.push(`route ${route.method} ${route.path} is ${op.method} ${op.path} on the server`);
    } else breaks.push(...[requestBreaks(route, op), responseBreaks(route, op)].filter((r) => r !== null));
    if (breaks.length > 0) {
      for (const reason of breaks) (named.has(id) ? fail : drift).push({ id, reason: named.has(id) ? reason : `${reason} (no code names it)` });
      continue;
    }
    const body = firstDifference(route.body, op.body);
    if (body !== null) drift.push({ id, reason: `request body differs at ${body}` });
    const responses = firstDifference(route.responses ?? {}, op.responses);
    if (responses !== null) drift.push({ id, reason: `2xx responses differ at ${responses}` });
  }
  for (const id of referenced) {
    if (!server.has(id) && !Object.hasOwn(extract, id)) fail.push({ id, reason: "named in the web's code, missing on the server" });
  }
  const info = [...server.keys()].filter((id) => !Object.hasOwn(extract, id)).sort();
  return { fail, drift, info, referenced: referenced.length };
}

/** Operation ids named as string literals in the web's code (not in tests or generated files). */
export function referencedOperationIds(root = ROOT, dirs = CODE_DIRS) {
  const ids = new Set();
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIR.has(entry.name)) walk(path);
      } else if (CODE_FILE.test(entry.name) && !NOT_CODE.test(entry.name)) {
        for (const m of readFileSync(path, "utf8").matchAll(OPERATION_ID)) ids.add(m[1]);
      }
    }
  };
  for (const dir of dirs) walk(join(root, dir));
  return [...ids];
}

/** The report as lines of text. */
export function report(result, { serverVersion = "?", extractSize = 0 } = {}) {
  const lines = [`server-contract-diff: server API ${serverVersion}, web extract ${extractSize} operation(s)`];
  for (const { id, reason } of result.fail) lines.push(`FAIL ${id}: ${reason}`);
  for (const { id, reason } of result.drift) lines.push(`DRIFT ${id}: ${reason}`);
  lines.push(`INFO ${result.info.length} server operation(s) not in the extract${result.info.length ? ": " + result.info.join(", ") : ""}`);
  lines.push(`referenced: ${result.referenced} operation id(s) named in the web's code`);
  if (result.fail.length > 0) lines.push(`fix: ${FIX}`);
  lines.push(result.fail.length === 0 ? `result: PASS${result.drift.length ? ` (${result.drift.length} drift)` : ""}` : `result: FAIL (${result.fail.length})`);
  return lines;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const specPath = process.argv[2];
  if (!specPath) {
    console.error("usage: node scripts/server-contract-diff.mjs <Institution_server>/openapi/v1.json");
    process.exit(2);
  }
  // exitCode, not exit(): a long report to a pipe must be written out before the process ends.
  const spec = JSON.parse(readFileSync(specPath, "utf8"));
  const extract = JSON.parse(readFileSync(join(ROOT, EXTRACT), "utf8"));
  const result = compare(extract, spec, referencedOperationIds());
  for (const line of report(result, { serverVersion: spec.info?.version, extractSize: Object.keys(extract).length })) console.log(line);
  process.exitCode = result.fail.length === 0 ? 0 : 1;
}
