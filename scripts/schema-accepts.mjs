// ARH-G1: does every JSON value that schema `narrow` allows also pass schema `wide`?
// Used by scripts/server-contract-diff.mjs: "does the web still accept what the
// server sends" and "does the server still accept what the web sends".
// Plain Node, no dependency: the CI job contract-drift installs nothing.
//
// The answer is null (yes) or the reason as text with a JSON pointer. Only a
// proven yes is a yes: a keyword this file does not know, or a pair it cannot
// decide (two different patterns), is a reason. One reading is not strict: a
// name that `narrow` does not list and only allows by being open
// (additionalProperties absent or true) is not taken as something it sends.

/** Keywords that say nothing about which values pass. */
const ANNOTATIONS = new Set(["description", "title", "default", "example", "examples", "deprecated", "$comment", "contentMediaType"]);
/** Keywords of one type; they say nothing about a value of another type. */
const OF_TYPE = {
  string: ["minLength", "maxLength", "pattern", "format"],
  number: ["minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum", "multipleOf"],
  array: ["items", "minItems", "maxItems", "uniqueItems"],
  object: ["properties", "required", "additionalProperties", "patternProperties", "minProperties", "maxProperties"],
};
const KNOWN = new Set(["type", "const", "anyOf", ...Object.values(OF_TYPE).flat()]);
/** Lower bounds: the wide one must not be higher. Upper bounds: not lower. */
const LOWER = ["minLength", "minItems", "minProperties"];
const UPPER = ["maxLength", "maxItems", "maxProperties"];
/** Keywords only an equal value satisfies for sure. */
const SAME = ["pattern", "format", "multipleOf", "uniqueItems"];

const isObject = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
const own = (o, k) => (isObject(o) && Object.hasOwn(o, k) ? o[k] : undefined);
export const pointer = (at, key) => `${at}/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`;
const where = (at) => at || "/";
const group = (type) => (type === "integer" ? "number" : type);
const typesOf = (schema) => (schema.type === undefined ? null : [schema.type].flat());
const typeOfValue = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v);
const typePasses = (types, type) => types === null || types.includes(type) || (type === "integer" && types.includes("number"));

/** A schema without its annotations; true and {} are the same open schema. */
function bare(schema) {
  if (schema === false) return false;
  if (!isObject(schema)) return {};
  return Object.fromEntries(Object.entries(schema).filter(([k, v]) => !ANNOTATIONS.has(k) && v !== undefined));
}

/** JSON values are equal, whatever the order of their keys. */
function same(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (isObject(a) && isObject(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((k) => Object.hasOwn(b, k) && same(a[k], b[k]));
  }
  return a === b;
}

/** Null when `wide` accepts everything `narrow` allows, else the first reason why not. */
export function accepts(wide, narrow, at = "") {
  const w = bare(wide);
  const n = bare(narrow);
  if (n === false || same(w, n)) return null;
  if (w === false) return `${where(at)}: not accepted at all`;
  for (const k of [...Object.keys(w), ...Object.keys(n)]) if (!KNOWN.has(k)) return `${where(at)}: cannot compare the keyword ${k}`;
  if (Object.keys(w).length === 0) return null;

  // A choice in `narrow`: each branch (with what stands next to it) must pass.
  if (n.anyOf !== undefined) {
    const { anyOf, ...rest } = n;
    for (const branch of anyOf) {
      const b = bare(branch);
      if (b === false) continue;
      // Keywords on both sides cannot be merged here; the branch alone allows more, so it is the safe one.
      const merged = Object.keys(b).some((k) => Object.hasOwn(rest, k)) ? b : { ...rest, ...b };
      const reason = accepts(w, merged, at);
      if (reason !== null) return reason;
    }
    return null;
  }
  if (Array.isArray(n.type)) {
    for (const type of n.type) {
      const reason = accepts(w, { ...n, type }, at);
      if (reason !== null) return reason;
    }
    return null;
  }
  if (w.anyOf !== undefined) {
    const { anyOf, ...rest } = w;
    const outside = accepts(rest, n, at);
    if (outside !== null) return outside;
    const reasons = anyOf.map((branch) => accepts(branch, n, at));
    if (reasons.includes(null)) return null;
    // The branch that got furthest says the most.
    return reasons.sort((a, b) => b.split(": ")[0].length - a.split(": ")[0].length)[0] ?? `${where(at)}: no branch`;
  }

  if (Object.hasOwn(n, "const")) return acceptsValue(w, n.const, at);
  if (Object.hasOwn(w, "const")) return `${where(at)}: only ${JSON.stringify(w.const)} is accepted`;
  const wideTypes = typesOf(w);
  if (n.type === undefined ? wideTypes !== null : !typePasses(wideTypes, n.type)) {
    return `${where(at)}: type ${n.type ?? "any"} is not accepted (${wideTypes.join(", ")})`;
  }
  for (const type of n.type === undefined ? Object.keys(OF_TYPE) : [group(n.type)]) {
    const reason = acceptsOfType(type, w, n, at);
    if (reason !== null) return reason;
  }
  return null;
}

/** One value (a const). A keyword not listed below (format, multipleOf, those of arrays and objects) is not decided here, so it is a no. */
function acceptsValue(w, value, at) {
  if (Object.hasOwn(w, "const")) return same(w.const, value) ? null : `${where(at)}: ${JSON.stringify(value)} is not accepted`;
  const type = typeOfValue(value);
  if (!typePasses(typesOf(w), type)) return `${where(at)}: ${JSON.stringify(value)} is not accepted`;
  const rules = (OF_TYPE[group(type)] ?? []).filter((k) => w[k] !== undefined);
  for (const k of rules) {
    const passes =
      k === "minLength" ? [...value].length >= w[k]
      : k === "maxLength" ? [...value].length <= w[k]
      : k === "pattern" ? new RegExp(w[k], "u").test(value)
      : k === "minimum" ? value >= w[k]
      : k === "maximum" ? value <= w[k]
      : k === "exclusiveMinimum" ? value > w[k]
      : k === "exclusiveMaximum" ? value < w[k]
      : false;
    if (!passes) return `${where(at)}: ${JSON.stringify(value)} is not accepted (${k})`;
  }
  return null;
}

function acceptsOfType(type, w, n, at) {
  for (const k of OF_TYPE[type] ?? []) {
    if (w[k] === undefined) continue;
    const less = `${where(at)}: ${k} ${JSON.stringify(n[k])} is not within ${JSON.stringify(w[k])}`;
    if (LOWER.includes(k) && w[k] > (n[k] ?? 0)) return less;
    if (UPPER.includes(k) && !(n[k] <= w[k])) return less;
    if (SAME.includes(k) && w[k] !== false && w[k] !== n[k]) return less;
  }
  if (type === "number") return acceptsRange(w, n, at);
  if (type === "array" && n.maxItems !== 0) return accepts(w.items, n.items, pointer(at, "items"));
  if (type === "object") return acceptsObject(w, n, at);
  return null;
}

function acceptsRange(w, n, at) {
  const { minimum: min = -Infinity, maximum: max = Infinity, exclusiveMinimum: above = -Infinity, exclusiveMaximum: below = Infinity } = n;
  if (w.minimum > Math.max(min, above) || w.maximum < Math.min(max, below)) return `${where(at)}: the range is not accepted`;
  if (w.exclusiveMinimum !== undefined && !(min > w.exclusiveMinimum || above >= w.exclusiveMinimum)) return `${where(at)}: the range is not accepted`;
  if (w.exclusiveMaximum !== undefined && !(max < w.exclusiveMaximum || below <= w.exclusiveMaximum)) return `${where(at)}: the range is not accepted`;
  return null;
}

/** Every schema an object schema applies to the property `name` (its rest schema when nothing names it). */
function schemasFor(schema, name) {
  const found = Object.entries(schema.patternProperties ?? {}).filter(([re]) => new RegExp(re, "u").test(name)).map(([, s]) => s);
  const named = own(schema.properties, name);
  if (named !== undefined) found.unshift(named);
  return found.length > 0 ? found : [schema.additionalProperties ?? true];
}

function acceptsObject(w, n, at) {
  const required = new Set(n.required ?? []);
  for (const name of w.required ?? []) if (!required.has(name)) return `${where(at)}: ${name} is required but may be missing`;

  const names = n.properties ?? {};
  for (const [name, schema] of Object.entries(names)) {
    const here = pointer(pointer(at, "properties"), name);
    if (bare(schema) === false) continue;
    for (const target of schemasFor(w, name)) {
      if (target === false) return `${here}: unknown field`;
      const reason = accepts(target, schema, here);
      if (reason !== null) return reason;
    }
  }
  // A name only `wide` lists, where `narrow` gives such names a schema (a record).
  for (const name of Object.keys(w.properties ?? {})) {
    if (Object.hasOwn(names, name)) continue;
    for (const schema of schemasFor(n, name)) {
      if (Object.keys(bare(schema)).length === 0) continue;
      const reason = accepts(w.properties[name], schema, pointer(pointer(at, "properties"), name));
      if (reason !== null) return reason;
    }
  }
  // Names neither side lists: by pattern, then the rest.
  const widePatterns = w.patternProperties ?? {};
  const narrowPatterns = n.patternProperties ?? {};
  for (const [re, schema] of Object.entries(narrowPatterns)) {
    const here = pointer(pointer(at, "patternProperties"), re);
    const targets = Object.hasOwn(widePatterns, re) ? Object.values(widePatterns) : [w.additionalProperties, ...Object.values(widePatterns)];
    for (const target of targets) {
      const reason = accepts(target, schema, here);
      if (reason !== null) return reason;
    }
  }
  for (const target of [w.additionalProperties, ...Object.entries(widePatterns).filter(([re]) => !Object.hasOwn(narrowPatterns, re)).map(([, s]) => s)]) {
    const reason = accepts(target, n.additionalProperties, pointer(at, "additionalProperties"));
    if (reason !== null) return reason;
  }
  return null;
}
