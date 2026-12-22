// ARH-G1: does the web's hand-kept contract extract still match the server?
// node scripts/server-contract-diff.mjs <Institution_server>/openapi/v1.json
//
// src/client/api.ts calls the server through @ductura/contracts and the extract
// src/client/migration-contracts.generated.json (refreshed by hand, see
// scripts/replay-contracts.mjs). Nothing else holds the extract to the server,
// so this compares every operation of the extract (method, path, JSON request
// body schema, 2xx responses) with the server's openapi/v1.json:
//   FAIL  an operation of the extract the server lacks, or has otherwise;
//   FAIL  an operation id the web's code names that the server lacks;
//   INFO  an operation the server has and the extract does not (the package
//         may carry it, or the web does not call it yet).
// Exit 1 on any FAIL. Schemas compare as JSON values: key order is ignored,
// array order is not. Path and query parameters are not compared yet.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EXTRACT = "src/client/migration-contracts.generated.json";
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
      const where = `${at}/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;
      if (!Object.hasOwn(b, key)) return `${where} (only in the web's extract)`;
      if (!Object.hasOwn(a, key)) return `${where} (only on the server)`;
      const d = firstDifference(a[key], b[key], where);
      if (d !== null) return d;
    }
    return null;
  }
  return Object.is(a, b) ? null : at || "/";
}

/** The server's operations by operationId: method, path, JSON body schema and 2xx responses. */
export function serverOperations(spec) {
  const ops = new Map();
  for (const [path, methods] of Object.entries(spec?.paths ?? {})) {
    for (const [method, op] of Object.entries(methods ?? {})) {
      if (!isObject(op) || typeof op.operationId !== "string") continue;
      ops.set(op.operationId, {
        path,
        method: method.toUpperCase(),
        body: op.requestBody?.content?.["application/json"]?.schema,
        responses: Object.fromEntries(Object.entries(op.responses ?? {}).filter(([status]) => status.startsWith("2"))),
      });
    }
  }
  return ops;
}

/**
 * Compares the extract (operationId -> route) and the operation ids the code names with the server's spec.
 * Returns { fail: [{ id, reason }], info: [id], referenced: n }.
 */
export function compare(extract, spec, referencedIds = []) {
  const server = serverOperations(spec);
  const fail = [];
  for (const [id, route] of Object.entries(extract)) {
    const op = server.get(id);
    if (op === undefined) {
      fail.push({ id, reason: "missing on the server" });
      continue;
    }
    if (op.method !== route.method || op.path !== route.path) {
      fail.push({ id, reason: `route ${route.method} ${route.path} is ${op.method} ${op.path} on the server` });
      continue;
    }
    const body = firstDifference(route.body, op.body);
    if (body !== null) fail.push({ id, reason: `request body differs at ${body}` });
    const responses = firstDifference(route.responses ?? {}, op.responses);
    if (responses !== null) fail.push({ id, reason: `2xx responses differ at ${responses}` });
  }
  const referenced = [...new Set(referencedIds)].sort();
  for (const id of referenced) {
    if (!server.has(id)) fail.push({ id, reason: "named in the web's code, missing on the server" });
  }
  const info = [...server.keys()].filter((id) => !Object.hasOwn(extract, id)).sort();
  return { fail, info, referenced: referenced.length };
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
  lines.push(`INFO ${result.info.length} server operation(s) not in the extract${result.info.length ? ": " + result.info.join(", ") : ""}`);
  lines.push(`referenced: ${result.referenced} operation id(s) named in the web's code`);
  lines.push(result.fail.length === 0 ? "result: PASS" : `result: FAIL (${result.fail.length})`);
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
