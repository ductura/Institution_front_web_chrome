// Temporary: adds server routes to src/client/migration-contract*.generated.* (or refreshes the ones already there).
// Run from the web repo root, with an Institution_server checkout that has the commit:
//   node scripts-privremeno/contract-extract.mjs <server-dir> <server-sha> <TASK-ID> <operationId> [<operationId> ...]
// e.g. node scripts-privremeno/contract-extract.mjs ../Institution_server d76ca3a95 ARH-D3 institution.legal-addendum.get institution.legal-addendum.post
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const [dir, sha, task, ...ids] = process.argv.slice(2);
if (!ids.length) throw new Error("usage: contract-extract.mjs <server-dir> <server-sha> <TASK-ID> <operationId...>");
const C = "src/client/";
const show = (path) => execFileSync("git", ["-C", dir, "show", `${sha}:${path}`], { encoding: "utf8", maxBuffer: 2 ** 28 });
const local = (name) => JSON.parse(readFileSync(C + name, "utf8"));
const api = JSON.parse(show("openapi/v1.json"));
const serverVectors = JSON.parse(show("server/contracts/generated/fake-server/vectors.json"));
const serverTypes = show("server/contracts/generated/types.ts");
const contracts = local("migration-contracts.generated.json");
const vectors = local("migration-contract-vectors.generated.json");
let types = readFileSync(C + "migration-contract-types.generated.ts", "utf8");
const routes = contracts.routes ?? contracts;
const list = Array.isArray(vectors) ? vectors : vectors.vectors;
const source = Array.isArray(serverVectors) ? serverVectors : serverVectors.vectors;
const block = (text, id) => {
  const from = text.indexOf(`  "${id}": {`);
  return from < 0 ? null : [from, text.indexOf("\n  };", from) + 5];
};

for (const id of ids) {
  const found = Object.entries(api.paths).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op })))
    .find(({ op }) => op.operationId === id);
  const typeAt = block(serverTypes, id);
  if (!found || !typeAt) throw new Error(`${id} is not in the server contract at ${sha}`);
  const { path, method, op } = found;
  const entry = { path, method: method.toUpperCase() };
  for (const [place, key] of [["path", "params"], ["query", "query"]]) {
    const found = (op.parameters ?? []).filter((p) => p.in === place);
    if (found.length) entry[key] = { type: "object", required: found.filter((p) => p.required).map((p) => p.name), properties: Object.fromEntries(found.map((p) => [p.name, p.schema])), additionalProperties: false };
  }
  if (op.requestBody) entry.body = op.requestBody.content["application/json"].schema;
  entry.responses = {};
  entry.errors = {};
  for (const [status, answer] of Object.entries(op.responses)) {
    const schema = answer.content?.["application/json"]?.schema;
    if (status[0] === "2") entry.responses[status] = answer;
    else if (schema) entry.errors[status] = (schema.oneOf ?? [schema]).map((s) => s.properties.error.const);
  }
  const known = id in routes;
  routes[id] = entry;
  const text = serverTypes.slice(...typeAt);
  const old = block(types, id);
  if (old) types = types.slice(0, old[0]) + text + types.slice(old[1]);
  else { const end = types.lastIndexOf("\n};"); types = `${types.slice(0, end)}\n${text}${types.slice(end)}`; }
  const first = list.findIndex((v) => v.route === id);
  const kept = list.filter((v) => v.route !== id);
  kept.splice(first < 0 ? kept.length : first, 0, ...source.filter((v) => v.route === id));
  list.splice(0, list.length, ...kept);
  console.log(known ? "refreshed" : "added", id, entry.method, path);
}
const note = `// ${task}: ${ids.join(", ")} from Institution_server ${sha.slice(0, 9)} (API ${api.info.version}).\n`;
if (!types.includes(note)) types = types.replace("export type MigrationOperations", () => `${note}export type MigrationOperations`);
writeFileSync(C + "migration-contracts.generated.json", `${JSON.stringify(contracts, null, 2)}\n`);
writeFileSync(C + "migration-contract-vectors.generated.json", `${JSON.stringify(vectors, null, 2)}\n`);
writeFileSync(C + "migration-contract-types.generated.ts", types);
