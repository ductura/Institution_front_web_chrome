// Adds one server operation to the temporary contract excerpt in src/client (see src/client/README.md), so that the
// excerpt is generated from the server's openapi/v1.json and never written by hand.
//   node scripts/izvadak-ugovora.mjs --server <Institution_server clone> --ref <commit> --operation <id> --label <task>
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const FILES = {
  routes: "src/client/migration-contracts.generated.json",
  types: "src/client/migration-contract-types.generated.ts",
  vectors: "src/client/migration-contract-vectors.generated.json",
};

/** The TypeScript type of a closed schema. A construct it does not know stops the run instead of widening to unknown. */
export function typeOf(schema) {
  if (schema.anyOf) return schema.anyOf.map(typeOf).join(" | ");
  if (schema.const !== undefined) return JSON.stringify(schema.const);
  if (schema.type === "string" || schema.type === "boolean" || schema.type === "null") return schema.type;
  if (schema.type === "number" || schema.type === "integer") return "number";
  if (schema.type === "array") return `(${typeOf(schema.items)})[]`;
  // A record the server checks itself (a source of any type): any keys, no named one.
  if (schema.type === "object" && schema.additionalProperties === true && Object.keys(schema.properties ?? {}).length === 0) return "{ [key: string]: unknown }";
  if (schema.type === "object" && schema.additionalProperties === false) {
    const required = new Set(schema.required ?? []);
    const fields = Object.entries(schema.properties).map(([name, value]) => `${JSON.stringify(name)}${required.has(name) ? "" : "?"}: ${typeOf(value)}`);
    return `{ ${fields.join("; ")} }`;
  }
  throw new Error(`unsupported schema: ${JSON.stringify(schema).slice(0, 200)}`);
}

/** The excerpt entry of an operation with path parameters only: a GET, or a PUT or POST with a JSON body. */
export function entryOf(openapi, operationId) {
  for (const [path, methods] of Object.entries(openapi.paths)) {
    for (const [method, operation] of Object.entries(methods)) {
      if (operation.operationId !== operationId) continue;
      const parameters = operation.parameters ?? [];
      const body = operation.requestBody?.content["application/json"]?.schema;
      const supported = ((method === "get" || method === "delete") && !operation.requestBody) || ((method === "put" || method === "post") && body !== undefined);
      if (!supported || parameters.some((p) => p.in !== "path")) {
        throw new Error(`${operationId}: only a GET, DELETE or a JSON PUT or POST with path parameters is supported`);
      }
      const params = parameters.length === 0 ? undefined : {
        type: "object", required: parameters.map((p) => p.name),
        properties: Object.fromEntries(parameters.map((p) => [p.name, p.schema])), additionalProperties: false,
      };
      const responses = Object.fromEntries(Object.entries(operation.responses).filter(([status]) => status.startsWith("2") || status === "304"));
      const errors = {};
      for (const { status, code } of [...operation["x-errors"]].sort((a, b) => a.status - b.status)) (errors[status] ??= []).push(code);
      return { path, method: method.toUpperCase(), ...(params && { params }), ...(body && { body }), responses, errors };
    }
  }
  throw new Error(`${operationId}: not in openapi/v1.json`);
}

function typeEntry(operationId, entry) {
  const success = Object.entries(entry.responses).map(([status, response]) => {
    const headers = Object.keys(response.headers ?? {}).map((name) => `${JSON.stringify(name)}?: string`).join("; ");
    const body = response.content === undefined && ["204", "304"].includes(status)
      ? "undefined" : typeOf(response.content["application/json"].schema);
    return `{ status: ${status}; body: ${body}; headers: { ${headers} } }`;
  }).join(" | ");
  if (!success) throw new Error(`${operationId}: no successful response`);
  const codes = [...new Set(Object.values(entry.errors).flat())].map((code) => JSON.stringify(code)).join(" | ");
  return [
    `  ${JSON.stringify(operationId)}: {`,
    `    params: ${entry.params ? typeOf(entry.params) : "undefined"};`,
    "    query: undefined;",
    `    body: ${entry.body ? typeOf(entry.body) : "undefined"};`,
    `    success: ${success};`,
    `    errorCode: ${codes};`,
    "  };",
  ].join("\n");
}

/** Puts `addition` before the last `closing` of a generated file, leaving every earlier byte as it was. */
function appendBefore(text, closing, separator, addition) {
  const end = text.lastIndexOf(closing);
  if (end < 0) throw new Error(`no ${JSON.stringify(closing)} to append before`);
  return `${text.slice(0, end)}${separator}${addition}${text.slice(end)}`;
}

/** The three excerpt files with the operation added; `source` is what the server answered for it at `commit`. */
export function addOperation(files, { openapi, vectors, operationId, commit, label }) {
  if (Object.hasOwn(JSON.parse(files.routes), operationId)) throw new Error(`${operationId}: already in the excerpt`);
  const entry = entryOf(openapi, operationId);
  const indented = (value) => JSON.stringify(value, null, 2).replace(/^/gm, "  ");
  const cases = vectors.vectors.map(({ name, request, response }) => indented({ route: operationId, name, request, response }));
  const header = `// ${label}: ${operationId} from Institution_server ${commit.slice(0, 8)} (API ${openapi.info.version}).\n`;
  return {
    routes: appendBefore(files.routes, "\n}", ",\n", `  ${JSON.stringify(operationId)}: ${indented(entry).slice(2)}`),
    types: header + appendBefore(files.types, "\n};", "\n", typeEntry(operationId, entry)),
    vectors: appendBefore(files.vectors, "\n]", ",\n", cases.join(",\n")),
  };
}

function main(args) {
  const option = (name) => {
    const value = args[args.indexOf(`--${name}`) + 1];
    if (!args.includes(`--${name}`) || value === undefined) throw new Error(`missing --${name}`);
    return value;
  };
  const server = option("server");
  const operationId = option("operation");
  const git = (...command) => execFileSync("git", ["-C", server, ...command], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const commit = git("rev-parse", `${option("ref")}^{commit}`).trim();
  const read = (path) => JSON.parse(git("show", `${commit}:${path}`));
  const root = fileURLToPath(new URL("..", import.meta.url));
  const files = Object.fromEntries(Object.entries(FILES).map(([key, path]) => [key, readFileSync(join(root, path), "utf8")]));
  const next = addOperation(files, {
    openapi: read("openapi/v1.json"), vectors: read(`server/contracts/vectors/${operationId}.json`),
    operationId, commit, label: option("label"),
  });
  for (const [key, path] of Object.entries(FILES)) writeFileSync(join(root, path), next[key]);
  console.log(`${operationId} added from ${commit.slice(0, 8)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
