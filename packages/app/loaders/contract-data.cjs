"use strict";

// Build-time loader for the two contract JSON files the API client reads (next.config.ts, turbopack.rules).
// Together they are about 5 MB of JSON, mostly the same sub-schemas written out thousands of times. The loader
// keeps the module's default export the same for its readers and writes every repeated value once:
//   compact(source)      drops only what no reader uses (see below),
//   pack(value)          [table, root]; {"$": n} stands for table[n],
//                        and {"@": {"id": s, "note?": t}} for a closed object schema: its fields, "?" marks an optional one,
//   unpack([table, root]) the same value again, with repeated parts shared instead of copied.
// The source files stay as they are, so there is no second copy in the repository to keep in step. Unit tests read the
// source files; contract-data.test.ts proves that what the build gets has the same schemas, routes and error codes.
//
// Left out: `description` of a schema (schema-check.ts ignores it) and of a response, and in openapi/v1.json also
// everything of an operation but its id, parameter names, body field names and response bodies. Request bodies of the
// package are checked by the package's own validators, api.ts takes only the field names from here. Any other schema
// keyword stays, also an unknown one: schema-check.ts must still refuse it.

const REF = "$";
const FIELDS = "@";
const CLOSED_OBJECT = ["additionalProperties", "properties", "required", "type"];
const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const mapValues = (object, change) => Object.fromEntries(Object.entries(object).map(([key, value]) => [key, change(value)]));

/** A schema without the `description` keyword; a field that is called "description" stays. */
function compactSchema(schema) {
  if (!isObject(schema)) return schema;
  const out = {};
  for (const [keyword, value] of Object.entries(schema)) {
    if (keyword === "description") continue;
    if ((keyword === "properties" || keyword === "patternProperties") && isObject(value)) out[keyword] = mapValues(value, compactSchema);
    else if (keyword === "items" || keyword === "additionalProperties") out[keyword] = compactSchema(value);
    else if ((keyword === "anyOf" || keyword === "oneOf") && Array.isArray(value)) out[keyword] = value.map(compactSchema);
    else out[keyword] = value;
  }
  return out;
}

/** A response with its headers and bodies; the content types stay also where they have no schema (a file). */
function compactResponse({ description: _description, content, ...rest }) {
  if (content === undefined) return rest;
  return { ...rest, content: mapValues(content, (media) => (media.schema === undefined ? media : { ...media, schema: compactSchema(media.schema) })) };
}

/** What api.ts reads of a request body (bodyNames): the field names, the anyOf branches, whether any name is allowed. */
function bodyNames(schema) {
  const out = {};
  if (schema.anyOf !== undefined) out.anyOf = schema.anyOf.map(bodyNames);
  if (schema.additionalProperties === true) out.additionalProperties = true;
  if (schema.properties !== undefined) out.properties = mapValues(schema.properties, () => true);
  return out;
}

function compactOperation(operation) {
  const out = { operationId: operation.operationId };
  if (operation.parameters !== undefined) out.parameters = operation.parameters.map(({ name, in: where }) => ({ name, in: where }));
  if (operation.requestBody !== undefined) {
    out.requestBody = { content: mapValues(operation.requestBody.content, (media) => ({ schema: bodyNames(media.schema) })) };
  }
  out.responses = mapValues(operation.responses, compactResponse);
  return out;
}

function compactRoute(route) {
  const out = { ...route };
  for (const part of ["params", "query", "body"]) if (route[part] !== undefined) out[part] = compactSchema(route[part]);
  out.responses = mapValues(route.responses, compactResponse);
  return out;
}

/** openapi/v1.json (it has `paths`) or migration-contracts.generated.json (routes by operation id). */
function compact(source) {
  return isObject(source.paths) && typeof source.openapi === "string"
    ? { paths: mapValues(source.paths, (methods) => mapValues(methods, compactOperation)) }
    : mapValues(source, compactRoute);
}

/**
 * Almost every object schema says the same three things around its fields, and names each required field twice. It is
 * written as its fields only, where unpack gives back exactly the same schema; any other value stays as it is.
 */
function foldSchema(value) {
  if (!isObject(value) || value.type !== "object" || value.additionalProperties !== false) return value;
  if (!isObject(value.properties) || !Array.isArray(value.required)) return value;
  if (Object.keys(value).sort().join() !== CLOSED_OBJECT.join()) return value;
  const names = Object.keys(value.properties);
  const required = names.filter((name) => value.required.includes(name));
  if (names.some((name) => name.endsWith("?")) || JSON.stringify(required) !== JSON.stringify(value.required)) return value;
  return { [FIELDS]: Object.fromEntries(names.map((name) => [required.includes(name) ? name : `${name}?`, value.properties[name]])) };
}

function pack(root) {
  // Equal values get one node; the key holds the numbers of the parts, not their text, so the work grows with the size only.
  const nodes = [];
  const ids = new Map();
  const isPart = (value) => typeof value === "object" && value !== null;
  const mapParts = (value, change) => (Array.isArray(value) ? value.map(change) : mapValues(value, change));
  function intern(value) {
    if (!isPart(value)) return value;
    for (const key of [REF, FIELDS]) if (Object.hasOwn(value, key)) throw new Error(`contract data: a key "${key}" would read as a reference`);
    const parts = mapParts(foldSchema(value), intern);
    const key = JSON.stringify(parts);
    if (!ids.has(key)) {
      ids.set(key, nodes.length);
      nodes.push({ parts, uses: 0, place: undefined });
      for (const part of Object.values(parts)) if (isPart(part)) nodes[part[REF]].uses += 1;
    }
    return { [REF]: ids.get(key) };
  }
  const table = [];
  function write(value) {
    if (!isPart(value)) return value;
    const node = nodes[value[REF]];
    if (node.place !== undefined) return { [REF]: node.place };
    // The parts first: a table row refers only to rows before it.
    const row = mapParts(node.parts, write);
    // A reference takes about ten characters, so a shorter value is written where it stands.
    if (node.uses < 2 || JSON.stringify(row).length < 14) return row;
    node.place = table.length;
    table.push(row);
    return { [REF]: node.place };
  }
  const packedRoot = write(intern(root));
  return [table, packedRoot];
}

// Its source text goes into the built module, so it uses nothing from outside.
function unpack([table, root]) {
  const read = (value) => {
    if (typeof value !== "object" || value === null) return value;
    if (typeof value.$ === "number") return table[value.$];
    for (const key of Object.keys(value)) value[key] = read(value[key]);
    if (value["@"] === undefined) return value;
    const properties = {};
    const required = [];
    for (const [key, field] of Object.entries(value["@"])) {
      const optional = key.endsWith("?");
      const name = optional ? key.slice(0, -1) : key;
      properties[name] = field;
      if (!optional) required.push(name);
    }
    return { type: "object", additionalProperties: false, required, properties };
  };
  for (let row = 0; row < table.length; row += 1) table[row] = read(table[row]);
  return read(root);
}

module.exports = function contractData(source) {
  const packed = JSON.stringify(pack(compact(JSON.parse(source))));
  return `${unpack.toString()}\nexport default unpack(JSON.parse(${JSON.stringify(packed)}));\n`;
};
Object.assign(module.exports, { compact, pack, unpack });
