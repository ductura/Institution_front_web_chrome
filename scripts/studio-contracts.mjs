// Refresh only the Studio, peer review, teacher comment and session contracts of the temporary migration extract.
// node scripts/studio-contracts.mjs ../Institution_server
// Add --plans to refresh only the shared revision plan endpoints.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const read = path => readFileSync(join(process.argv[2], path), "utf8");
const { paths, info } = JSON.parse(read("openapi/v1.json"));
const types = read("server/contracts/generated/types.ts");
const write = (name, value) => writeFileSync(new URL("../src/client/" + name, import.meta.url), value);
const client = name => readFileSync(new URL("../src/client/" + name, import.meta.url), "utf8");
const contracts = "migration-contracts.generated.json";
const vectors = "migration-contract-vectors.generated.json";
const plansOnly = process.argv.includes("--plans");
const operations = plansOnly ? "revision-plan-types.generated.ts" : "migration-contract-types.generated.ts";
const routes = JSON.parse(client(contracts));
const peer = id => id.startsWith("peer-review.") || id.startsWith("student.peer-review");
const peerIds = Object.values(paths).flatMap(methods => Object.values(methods).map(op => op.operationId).filter(id => id && peer(id)));
const planIds = ["work.revision-plans.get", "work.revision-plans.post", "work.revision-plan-steps.post"];
const refreshed = id => plansOnly ? planIds.includes(id) : peer(id) || id.startsWith("work.studio-exchange.") || id.startsWith("teacher.studio.") || id === "collaboration.comments.post";
const previous = JSON.parse(client(vectors));
const additions = JSON.parse(read("server/contracts/generated/fake-server/vectors.json"))
  .filter(v => refreshed(v.route));
const remaining = new Map(additions.map(v => [v.route + "/" + v.name, v]));
const current = previous.map(v => {
  if (!refreshed(v.route)) return v;
  const key = v.route + "/" + v.name;
  const next = remaining.get(key);
  if (!next) throw Error("Missing test vector " + key);
  remaining.delete(key);
  return next;
});
let declarations = plansOnly ? "// Revision plans from Institution_server API " + info.version + ".\nexport type RevisionPlanOperations = {\n};\n" : client(operations).replace(/^\/\/ Studio: .*\n/m, "")
  .replace("export type MigrationOperations", "// Studio: teacher.studio.*, work.studio-exchange.*, peer review, collaboration.comments.post and profile.me.get from Institution_server API " + info.version + ".\nexport type MigrationOperations");
for (const id of plansOnly ? planIds : ["work.studio-exchange.get", "work.studio-exchange.post", "teacher.studio.get", "teacher.studio.put", "profile.me.get", "collaboration.comments.post", ...peerIds]) {
  const method = id.split(".").at(-1);
  const [path, methods] = Object.entries(paths).find(([, v]) => v[method]?.operationId === id);
  const { parameters, requestBody, responses } = methods[method];
  const params = (parameters ?? []).filter(p => p.in === "path");
  const query = (parameters ?? []).filter(p => p.in === "query");
  if (query.length + params.length !== (parameters ?? []).length || query.some(p => p.required)) throw Error(id);
  if (params.some(p => p.in !== "path" || !p.required)) throw Error(id);
  const errors = {};
  for (const [status, response] of Object.entries(responses)) {
    if (status.startsWith("2")) continue;
    const schema = response.content["application/json"].schema;
    errors[status] = (schema.oneOf ?? [schema]).map(item => item.properties.error.const);
  }
  routes[id] = {
    path, method: method.toUpperCase(),
    params: !params.length ? undefined : {
      type: "object", required: params.map(p => p.name),
      properties: Object.fromEntries(params.map(p => [p.name, p.schema])), additionalProperties: false,
    },
    query: !query.length ? undefined : {
      type: "object", properties: Object.fromEntries(query.map(p => [p.name, p.schema])), additionalProperties: false,
    },
    body: requestBody?.content["application/json"].schema,
    responses: Object.fromEntries(Object.entries(responses).filter(([status]) => status.startsWith("2"))), errors,
  };
  const start = types.indexOf('  "' + id + '": {');
  const end = types.indexOf("\n  };", start);
  if (start < 0 || end < 0) throw Error(id);
  const block = types.slice(start, end + 5);
  const position = declarations.indexOf('  "' + id + '": {');
  if (position === -1) declarations = declarations.trimEnd().slice(0, -2) + block + "\n};\n";
  else declarations = declarations.slice(0, position) + block + declarations.slice(declarations.indexOf("\n  };", position) + 5);
}
write(contracts, JSON.stringify(routes, null, 2) + "\n");
write(vectors, JSON.stringify([...current, ...remaining.values()], null, 2) + "\n");
write(operations, declarations);
