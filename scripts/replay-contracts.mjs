// Refresh one route of the extract from the canonical server's generated contract, or add it when the extract does
// not have it yet. Without a route id it is the exact-revision restore route.
// node scripts/replay-contracts.mjs ../Institution_server [collaboration.comments.post]
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

if (!process.argv[2]) throw Error("Pass the Institution_server checkout path");
const server = (path) => readFileSync(join(process.argv[2], path), "utf8");
const local = (path) => new URL("../src/client/" + path, import.meta.url);
const read = (path) => readFileSync(local(path), "utf8");
const write = (path, value) => writeFileSync(local(path), value);
const { paths, info } = JSON.parse(server("openapi/v1.json"));
const RESTORE = "work.restore.post";
const id = process.argv[3] ?? RESTORE;
const [path, method, operation] = Object.entries(paths).flatMap(([path, methods]) =>
  Object.entries(methods).map(([method, operation]) => [path, method, operation])).find(([, , o]) => o.operationId === id) ?? [];
if (!operation) throw Error("No route " + id + " on the server");
const { parameters = [], requestBody, responses } = operation;
if (parameters.some((p) => p.in !== "path" || !p.required)) throw Error("Unexpected parameters of " + id);
const errors = {};
for (const [status, response] of Object.entries(responses)) {
  if (status.startsWith("2")) continue;
  const schema = response.content["application/json"].schema;
  errors[status] = (schema.oneOf ?? [schema]).map((item) => item.properties.error.const);
}
const routes = JSON.parse(read("migration-contracts.generated.json"));
routes[id] = {
  path, method: method.toUpperCase(),
  params: { type: "object", required: parameters.map((p) => p.name),
    properties: Object.fromEntries(parameters.map((p) => [p.name, p.schema])), additionalProperties: false },
  ...(requestBody ? { body: requestBody.content["application/json"].schema } : {}),
  responses: Object.fromEntries(Object.entries(responses).filter(([status]) => status.startsWith("2"))), errors,
};
write("migration-contracts.generated.json", JSON.stringify(routes, null, 2) + "\n");
const vectors = JSON.parse(read("migration-contract-vectors.generated.json"));
const fresh = JSON.parse(server("server/contracts/generated/fake-server/vectors.json")).filter((v) => v.route === id);
const remaining = new Map(fresh.map((v) => [v.name, v]));
const updated = vectors.map((vector) => {
  if (vector.route !== id) return vector;
  const replacement = remaining.get(vector.name);
  if (!replacement) throw Error("Missing vector " + vector.name);
  remaining.delete(vector.name);
  return replacement;
});
const last = updated.findLastIndex((v) => v.route === id);
updated.splice(last < 0 ? updated.length : last + 1, 0, ...remaining.values());
write("migration-contract-vectors.generated.json", JSON.stringify(updated, null, 2) + "\n");
const source = server("server/contracts/generated/types.ts");
const start = source.indexOf('  "' + id + '": {');
const end = source.indexOf("\n  };", start);
if (start < 0 || end < 0) throw Error("Missing generated type of " + id);
let declarations = read("migration-contract-types.generated.ts");
const offset = declarations.indexOf('  "' + id + '": {');
const type = source.slice(start, end + 5);
if (offset < 0) {
  const close = declarations.lastIndexOf("\n}");
  if (close < 0) throw Error("Missing the end of the migration types");
  declarations = declarations.slice(0, close) + "\n" + type + declarations.slice(close);
} else declarations = declarations.slice(0, offset) + type + declarations.slice(declarations.indexOf("\n  };", offset) + 5);
if (id === RESTORE) declarations = declarations.replace(/^\/\/ Replay restore: .*\n/m, "")
  .replace("export type MigrationOperations", "// Replay restore: work.restore.post from Institution_server API " + info.version + ".\nexport type MigrationOperations");
write("migration-contract-types.generated.ts", declarations);
