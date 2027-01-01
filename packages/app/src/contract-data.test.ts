import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";

import { describe, expect, it } from "vitest";

import nextConfig from "../next.config.ts";
import { SUPPORTED_KEYWORDS } from "../../../src/client/schema-check.ts";

type Json = Record<string, unknown>;
type Loader = ((source: string) => string) & { compact(source: unknown): Json; pack(value: unknown): [unknown[], unknown]; unpack(packed: unknown): unknown };
const load = createRequire(import.meta.url);
const loader = load("../loaders/contract-data.cjs") as Loader;
const importLoader = load("../loaders/contract-import.cjs") as (source: string) => string;

const clientRequire = createRequire(new URL("../../../src/client/api.ts", import.meta.url));
const openapiText = readFileSync(clientRequire.resolve("@ductura/contracts/openapi/v1.json"), "utf8");
const routesText = readFileSync(new URL("../../../src/client/migration-contracts.generated.json", import.meta.url), "utf8");

// Once for the whole file: each takes over a second.
const openapiModule = loader(openapiText);
const routesModule = loader(routesText);

/** What the module the build gets exports, run as the browser would. */
function exported(code: string): unknown {
  expect(code).toContain("export default ");
  return new Function(code.replace("export default ", "return "))() as unknown;
}

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** Written apart from the loader: the schema with `description` taken out wherever it is a keyword. */
function withoutDescription(schema: unknown): unknown {
  if (Array.isArray(schema)) return schema.map(withoutDescription);
  if (!isObject(schema)) return schema;
  return Object.fromEntries(Object.entries(schema).filter(([key]) => key !== "description").map(([key, value]) => {
    if (key === "const" || key === "default" || key === "required") return [key, value];
    if (key !== "properties" && key !== "patternProperties") return [key, withoutDescription(value)];
    return [key, Object.fromEntries(Object.entries(value as Json).map(([name, field]) => [name, withoutDescription(field)]))];
  }));
}

type Response = { description?: string; headers?: unknown; content?: Record<string, { schema?: unknown }> };
function response({ description: _description, content, ...rest }: Response): Json {
  return {
    ...rest,
    ...(content === undefined ? {} : {
      content: Object.fromEntries(Object.entries(content).map(([type, media]) => [type, "schema" in media ? { ...media, schema: withoutDescription(media.schema) } : media])),
    }),
  };
}
const responses = (all: Record<string, Response>) => Object.fromEntries(Object.entries(all).map(([status, one]) => [status, response(one)]));

type Body = { properties?: Json; anyOf?: Body[]; additionalProperties?: unknown };
/** As bodyNames in api.ts. */
function names(schema: Body): string[] | null {
  if (schema.anyOf !== undefined) {
    const branches = schema.anyOf.map(names);
    return branches.includes(null) ? null : branches.flatMap((branch) => branch ?? []);
  }
  return schema.additionalProperties === true ? null : Object.keys(schema.properties ?? {});
}
type Operation = {
  operationId: string; parameters?: { name: string; in: string }[];
  requestBody?: { content: Record<string, { schema: Body }> }; responses: Record<string, Response>;
};
const read = (operation: Operation) => ({
  operationId: operation.operationId,
  parameters: operation.parameters?.map((p) => [p.in, p.name]),
  body: Object.entries(operation.requestBody?.content ?? {}).map(([type, media]) => [type, names(media.schema)]),
});

describe("contract data of the build", () => {
  it("has every migration route with the same path, method, schemas and error codes", () => {
    const source = JSON.parse(routesText) as Record<string, Json>;
    const expected = Object.fromEntries(Object.entries(source).map(([id, route]) => [id, {
      ...route,
      ...Object.fromEntries(["params", "query", "body"].filter((part) => part in route).map((part) => [part, withoutDescription(route[part])])),
      responses: responses(route.responses as Record<string, Response>),
    }]));
    const actual = exported(routesModule) as Json;
    expect(Object.keys(actual)).toEqual(Object.keys(source));
    // Compared one by one with node:util: toStrictEqual over all of them takes seconds.
    expect(Object.keys(expected).filter((id) => !isDeepStrictEqual(actual[id], expected[id]))).toEqual([]);
  });

  it("has every operation of the package with the same parameters, body field names and responses", () => {
    const { paths } = JSON.parse(openapiText) as { paths: Record<string, Record<string, Operation>> };
    const actual = (exported(openapiModule) as { paths: typeof paths }).paths;
    expect(Object.keys(actual)).toEqual(Object.keys(paths));
    const different: string[] = [];
    for (const [path, methods] of Object.entries(paths)) {
      expect(Object.keys(actual[path] ?? {})).toEqual(Object.keys(methods));
      for (const [method, operation] of Object.entries(methods)) {
        const got = actual[path]?.[method] as Operation;
        if (!isDeepStrictEqual(read(got), read(operation)) || !isDeepStrictEqual(got.responses, responses(operation.responses))) different.push(`${method} ${path}`);
      }
    }
    expect(different).toEqual([]);
  });

  it("keeps a field called description and a keyword the schema check would refuse", () => {
    const body = { type: "object", description: "text", properties: { description: { type: "string", description: "text" } }, unknownKeyword: 1 };
    const route = { path: "/a", method: "POST", body, responses: { 200: { description: "ok" } }, errors: {} };
    expect(SUPPORTED_KEYWORDS.has("unknownKeyword")).toBe(false);
    expect(exported(loader(JSON.stringify({ a: route })))).toStrictEqual({
      a: { path: "/a", method: "POST", body: { type: "object", properties: { description: { type: "string" } }, unknownKeyword: 1 }, responses: { 200: {} }, errors: {} },
    });
  });

  it("refuses data whose own key would read as a reference", () => {
    expect(() => loader.pack({ a: { $: 1 } })).toThrow("reference");
    expect(() => loader.pack({ a: { "@": 1 } })).toThrow("reference");
  });

  it("gives back a closed object schema exactly, and writes any other shape out in full", () => {
    const field = { type: "string", maxLength: 20 };
    const closed = { type: "object", additionalProperties: false, required: ["a"], properties: { a: field, b: field } };
    const schemas = {
      closed,
      nested: { ...closed, properties: { a: closed, b: { type: "array", items: closed } } },
      noneRequired: { ...closed, required: [] },
      noFields: { ...closed, required: [], properties: {} },
      otherOrder: { ...closed, required: ["b", "a"] },
      unknownRequired: { ...closed, required: ["a", "c"] },
      repeatedRequired: { ...closed, required: ["a", "a"] },
      noRequired: { type: "object", additionalProperties: false, properties: { a: field } },
      open: { ...closed, additionalProperties: true },
      extraKeyword: { ...closed, minProperties: 1 },
      questionMark: { ...closed, properties: { a: field, "b?": field } },
    };
    const packed = loader.pack(schemas);
    expect(JSON.stringify(packed)).toContain('"b?"');
    const back = loader.unpack(JSON.parse(JSON.stringify(packed)));
    expect(back).toStrictEqual(schemas);
  });

  it("is much smaller than the source, and next.config.ts uses it for both files", () => {
    const minified = (text: string) => JSON.stringify(JSON.parse(text)).length;
    expect(routesModule.length).toBeLessThan(minified(routesText) / 2);
    expect(openapiModule.length).toBeLessThan(minified(openapiText) / 5);
    const rules = nextConfig.turbopack?.rules ?? {};
    const { "*.{ts,tsx}": _imports, ...data } = rules;
    expect(Object.keys(data)).toEqual(["**/src/client/migration-contracts.generated.json", "**/@ductura/contracts/openapi/v1.json"]);
    for (const rule of Object.values(data)) expect(rule).toEqual({ loaders: [{ loader: "./loaders/contract-data.cjs", options: { revision: expect.stringMatching(/^[a-f0-9]{64}$/) } }], as: "*.js" });
  });

  it("takes the JSON attribute off the imports of the two files only, at the same line and column", () => {
    const rule = nextConfig.turbopack?.rules?.["*.{ts,tsx}"] as { condition: { content: RegExp }; loaders: unknown[] };
    expect(rule.loaders).toEqual([{ loader: "./loaders/contract-import.cjs", options: { revision: expect.stringMatching(/^[a-f0-9]{64}$/) } }]);
    for (const path of ["@ductura/contracts/openapi/v1.json", "./migration-contracts.generated.json", "../../src/client/migration-contracts.generated.json"]) {
      const line = `import data from "${path}" with { type: "json" };\nnext();`;
      expect(rule.condition.content.test(line)).toBe(true);
      expect(importLoader(line)).toBe(`import data from "${path}"${" ".repeat(' with { type: "json" }'.length)};\nnext();`);
    }
    const other = 'import data from "./other.json" with { type: "json" };';
    expect(rule.condition.content.test(other)).toBe(false);
    expect(importLoader(other)).toBe(other);
    const api = readFileSync(new URL("../../../src/client/api.ts", import.meta.url), "utf8");
    expect(rule.condition.content.test(api)).toBe(true);
    expect(importLoader(api)).not.toMatch(/(?:openapi\/v1|migration-contracts\.generated)\.json["']\s+with/);
    expect(importLoader(api)).toHaveLength(api.length);
  });
});
