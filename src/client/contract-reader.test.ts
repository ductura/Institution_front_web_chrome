// The client's reader against every vector of migration-contract-vectors.generated.json (ZEL-W19).
// When the server changes a contract, the extract and its vectors are regenerated and this file fails in
// CI before the merge, not in the app. For each vector with a JSON answer the reader (createApi in api.ts)
// must accept the valid answer, refuse a field of the wrong type and refuse an answer that lacks a required
// field. Negative checks cover the outer schema and union branches distinguished by a tag or sole key. Every vector
// with an object answer needs at least one negative check or an explicit entry in NO_MUTABLE_FIELDS.
import { describe, expect, it } from "vitest";
import { createApi, RESPONSES, type ApiOperationId, type Input } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { matchesSchema } from "./schema-check";

const BASE_URL = "https://ductura.example.invalid";
type Vector = (typeof vectors)[number];
type Json = Record<string, unknown>;

function answering(status: number, body: unknown, contentType: string): typeof fetch {
  return async () => new Response(JSON.stringify(body), { status, headers: { "content-type": contentType } });
}

function inputOf(vector: Vector): Input<ApiOperationId> {
  const { params, query, body } = vector.request as { params?: unknown; query?: unknown; body?: unknown };
  return { params, query, body } as Input<ApiOperationId>;
}

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The existing type-or-shape mutation for fields declared on the outer schema. */
function otherType(value: unknown): unknown {
  return typeof value === "string" ? 12345 : { wrong: true };
}

function schemaOf(vector: Vector): Json | undefined {
  const spec = RESPONSES.get(vector.route)?.[String(vector.response.status)];
  return spec?.content?.["application/json"]?.schema as Json | undefined;
}

/** Vectors (`route name`) without a supported single-field mutation. */
// Their unions lack a unique discriminator for the vector, or the outer schema has no directly mutable field.
const NO_MUTABLE_FIELDS = new Set<string>([
  "student.practice-feedback.post budget-exceeded",
  "student.practice-feedback.post completed",
  "student.practice-feedback.post idempotency-conflict",
  "student.practice-feedback.post in-progress",
  "student.practice-feedback.post provider-failed",
  "student.practice-feedback.post request-outcome-unknown",
  "collaboration.revision-requests.post accepted-without-range",
  "collaboration.revision-requests.post applied",
  "collaboration.revision-requests.post created",
  "collaboration.revision-requests.post created-with-due",
  "collaboration.revision-requests.post listed",
  "collaboration.revision-requests.post listed-with-due",
  "live.document.get state",
  "live.document.get submitted",
  // These responses are opaque snapshots. The versioned reader checks both
  // missing and mistyped fields against matching byte hashes in live-reader.test.ts.
  "teacher.work.live.get submitted",
  "teacher.work.live.get shared",
  "student.assistant-request.post ai-disabled",
  "student.assistant-request.post budget-exceeded",
  "student.assistant-request.post completed",
  "student.assistant-request.post forbidden",
  "student.assistant-request.post idempotency-conflict",
  "student.assistant-request.post in-progress",
  "student.assistant-request.post provider-failed",
  "student.assistant-request.post purpose-not-allowed",
  "student.assistant-request.post request-outcome-unknown",
  "teacher.merlin-package.get expired",
  "teacher.merlin-package.get failed",
  "teacher.merlin-package.get queued",
  "teacher.merlin-package.get ready",
  // work.restore.post (INT-21 C): recorded/already_recorded with a revision, or no_matching_revision alone.
  "work.restore.post already-recorded",
  "work.restore.post no-matching-revision",
  "work.restore.post recorded",
  "work.restore.post recorded-exact-revision",
  "work.restore.post already-recorded-exact-revision",
  "work.restore.post no-matching-exact-revision",
  // work.checkpoints.post (ED-CIJELI): saved/already_saved with a revision, or no_saved_revision alone; the first
  // branch's `outcome` is itself a union of two consts, so the vector has no unique discriminator to mutate.
  "work.checkpoints.post already-saved",
  "work.checkpoints.post no-saved-revision",
  "work.checkpoints.post saved",
  "work.version.get diff",
  "work.version.get slides-snapshot",
  "work.version.get snapshot",
  "work.version.get submitted-snapshot",
]);

function propertiesOf(schema: Json | undefined): Json {
  return isObject(schema?.properties) ? schema.properties : {};
}

function requiredOf(schema: Json | undefined): string[] {
  return Array.isArray(schema?.required) ? (schema.required as string[]) : [];
}

/**
 * A union whose branches carry no const at all and share one shape: the same required fields and the same
 * properties, differing only in bounds or types (a page: fewer entries and no cursor, or a full page and one).
 */
function sameShapeUnion(branches: unknown): Json[] | undefined {
  if (!Array.isArray(branches) || branches.length < 2 || !branches.every(isObject)) return undefined;
  const [first] = branches;
  if (!first) return undefined;
  const shape = (schema: Json) => JSON.stringify([[...requiredOf(schema)].sort(), Object.keys(propertiesOf(schema)).sort()]);
  const untagged = (schema: Json) => Object.values(propertiesOf(schema)).every((property) => !isObject(property) || !Object.hasOwn(property, "const"));
  const same = branches.every((schema) => untagged(schema) && requiredOf(schema).length > 0 && shape(schema) === shape(first));
  return same ? branches : undefined;
}

/** The replacement for a field that every branch declares a type for and none of those types allows. */
function wrongEverywhere(branches: Json[], key: string, value: unknown): unknown {
  const replacements = branches.map((schema) => {
    const property = propertiesOf(schema)[key];
    const typed = isObject(property) && (typeof property.type === "string" || Array.isArray(property.type));
    return typed ? wrongBranchValue(property, value) : undefined;
  });
  return replacements.every((wrong) => wrong !== undefined) ? replacements[0] : undefined;
}

type CheckSource = { schema: Json | undefined; matchesSibling?: (answer: Json) => boolean };

/**
 * Some results are closed single-key objects, e.g. { id } for a new comment
 * or { comments } for a list. A changed value or missing key can never supply
 * the other branch's required key. Do not select ambiguous or open shapes.
 */
function soleKeyBranch(branches: unknown, body: Json): CheckSource | undefined {
  if (!Array.isArray(branches) || branches.length < 2 || !branches.every(isObject)) return undefined;
  const [key] = Object.keys(body);
  if (!key || Object.keys(body).length !== 1) return undefined;
  const keys = new Set<string>();
  let selected: Json | undefined;
  for (const branch of branches) {
    const [required] = requiredOf(branch);
    const fields = propertiesOf(branch);
    if (branch.type !== "object" || branch.additionalProperties !== false || !required
      || requiredOf(branch).length !== 1 || Object.keys(fields).length !== 1
      || !Object.hasOwn(fields, required) || keys.has(required)) return undefined;
    keys.add(required);
    if (required === key) selected = branch;
  }
  return selected ? { schema: selected, matchesSibling: () => false } : undefined;
}

/** Select a branch using only fields that every branch requires to have a JSON const. */
function selectBranch(branches: unknown, body: Json): CheckSource | undefined {
  if (!Array.isArray(branches) || !branches.every(isObject)) return undefined;
  const tagged = branches.map((schema) => {
    const properties = propertiesOf(schema);
    const tags = new Map<string, unknown>();
    for (const key of requiredOf(schema)) {
      const property = properties[key];
      if (isObject(property) && Object.hasOwn(property, "const")) tags.set(key, property.const);
    }
    return { schema, tags };
  });
  const [first] = tagged;
  if (!first) return undefined;
  const shared = [...first.tags.keys()].filter((key) => tagged.every(({ tags }) => tags.has(key)));
  if (shared.length === 0) return undefined;

  // Use the contract's JSON equality on the tags alone. The reader still tests the full mutation.
  const matchesTags = (tags: Map<string, unknown>, answer: Json) =>
    shared.every((key) => Object.hasOwn(answer, key) && matchesSchema({ const: tags.get(key) }, answer[key]));
  const [selected, tied] = tagged.filter(({ tags }) => matchesTags(tags, body));
  if (!selected || tied) return undefined;
  return {
    schema: selected.schema,
    matchesSibling: (answer) => tagged.some((branch) => branch !== selected && matchesTags(branch.tags, answer)),
  };
}

function wrongBranchValue(property: Json, value: unknown): unknown {
  // An arbitrary object may still satisfy an object field in a branch.
  const wrong = isObject(value) ? 12345 : otherType(value);
  if (Object.hasOwn(property, "const")) return wrong;
  const types = Array.isArray(property.type) ? property.type : [property.type];
  const allowsWrongType = typeof wrong === "number"
    ? types.includes("number") || types.includes("integer")
    : types.includes("object");
  return allowsWrongType ? undefined : wrong;
}

/** Collect single-field mutations while retaining the outer schema's existing checks. */
function negativeChecks(schema: Json | undefined, body: Json) {
  const sources: CheckSource[] = [{ schema }];
  const untagged: Json[][] = [];
  for (const keyword of ["anyOf", "oneOf"] as const) {
    const selected = selectBranch(schema?.[keyword], body) ?? soleKeyBranch(schema?.[keyword], body);
    const branches = selected ? undefined : sameShapeUnion(schema?.[keyword]);
    if (selected) sources.push(selected);
    else if (branches) untagged.push(branches);
  }

  const wrongType = new Map<string, unknown>();
  const missing = new Set<string>();
  // No branch can be singled out in a same-shape union, so the checks come from the schemas alone: a field that
  // every branch requires, and a replacement that no branch's declared type allows. The reader then tests them.
  for (const branches of untagged) {
    for (const key of requiredOf(branches[0])) missing.add(key);
    for (const key of Object.keys(body)) {
      const wrong = wrongEverywhere(branches, key, body[key]);
      if (wrong !== undefined) wrongType.set(key, wrong);
    }
  }
  for (const { schema: source, matchesSibling } of sources) {
    const properties = propertiesOf(source);
    for (const key of Object.keys(body)) {
      const property = properties[key];
      if (wrongType.has(key) || !isObject(property) || !("type" in property || Object.hasOwn(property, "const"))) continue;
      const wrong = matchesSibling ? wrongBranchValue(property, body[key]) : otherType(body[key]);
      // A changed discriminator can make an otherwise invalid mutation valid in a sibling branch.
      if (wrong !== undefined && !matchesSibling?.({ ...body, [key]: wrong })) wrongType.set(key, wrong);
    }
    // Removing a shared discriminator also rules out every sibling because each requires it.
    for (const key of requiredOf(source)) if (Object.hasOwn(body, key)) missing.add(key);
  }
  return { wrongType, missing };
}

describe.each(["anyOf", "oneOf"] as const)("response mutations for %s", (keyword) => {
  const branch = (state: unknown) => ({
    type: "object",
    properties: { state: { const: state }, payload: { type: "object" } },
    required: ["state", "payload"],
  });
  const body = { state: "ready", payload: {} };
  const branches = [branch("pending"), branch("ready")];
  const empty = { wrongType: new Map(), missing: new Set() };

  it("checks the selected branch and still checks the outer schema", () => {
    const schema = {
      [keyword]: branches,
      properties: { meta: { type: "object", additionalProperties: false } },
      required: ["meta"],
    };
    const checks = negativeChecks(schema, { ...body, meta: {} });
    expect(checks.wrongType).toEqual(new Map<string, unknown>([
      ["meta", { wrong: true }], ["state", 12345], ["payload", 12345],
    ]));
    expect(checks.missing).toEqual(new Set(["meta", "state", "payload"]));
  });

  it("skips a replacement that can validate in a sibling branch", () => {
    const schema = { [keyword]: [branch("ready"), branch(12345)] };
    expect(matchesSchema(schema, { ...body, state: 12345 })).toBe(true);
    const checks = negativeChecks(schema, body);
    expect(checks.wrongType).toEqual(new Map([["payload", 12345]]));
    expect(checks.missing).toEqual(new Set(["state", "payload"]));
  });

  it("compares JSON discriminator values regardless of object key order", () => {
    const schema = { [keyword]: [branch({ a: 1, b: 2 }), branch(null)] };
    const checks = negativeChecks(schema, { ...body, state: { b: 2, a: 1 } });
    expect(checks.missing).toEqual(new Set(["state", "payload"]));
  });

  it("skips a replacement whose type the field allows", () => {
    const ready = branch("ready");
    const schema = { [keyword]: [
      { ...ready, properties: { ...ready.properties, payload: { type: ["object", "integer"] } } },
      branch("pending"),
    ] };
    const checks = negativeChecks(schema, body);
    expect(checks.wrongType).toEqual(new Map([["state", 12345]]));
    expect(checks.missing).toEqual(new Set(["state", "payload"]));
  });

  it.each([
    { name: "duplicate matching tags", variants: [branch("ready"), branch("ready")], answer: body },
    { name: "a missing tag", variants: branches, answer: { payload: {} } },
    { name: "an unknown tag", variants: branches, answer: { ...body, state: "unknown" } },
    { name: "an optional tag", variants: [branch("ready"), { ...branch("pending"), required: ["payload"] }], answer: body },
    { name: "a branch with no object schema", variants: [branch("ready"), true], answer: body },
  ])("adds no branch checks for $name", ({ variants, answer }) => {
    expect(negativeChecks({ [keyword]: variants }, answer)).toEqual(empty);
  });

  describe("a same-shape union without a const", () => {
    const page = (entries: Json, next: Json) => ({
      type: "object", additionalProperties: false, required: ["entries", "next"],
      properties: { entries: { type: "array", ...entries }, next },
    });
    const pages = [page({ maxItems: 1 }, { type: "null" }), page({ minItems: 2, maxItems: 2 }, { type: "integer" })];

    it("mutates what no branch accepts", () => {
      const checks = negativeChecks({ [keyword]: pages }, { entries: [], next: null });
      expect(checks.wrongType).toEqual(new Map<string, unknown>([["entries", { wrong: true }], ["next", { wrong: true }]]));
      expect(checks.missing).toEqual(new Set(["entries", "next"]));
    });

    it("skips a replacement that another branch accepts", () => {
      const lenient = [pages[0], page({ minItems: 2, maxItems: 2 }, { type: "object" })];
      const checks = negativeChecks({ [keyword]: lenient }, { entries: [], next: null });
      expect(checks.wrongType).toEqual(new Map<string, unknown>([["entries", { wrong: true }]]));
      expect(checks.missing).toEqual(new Set(["entries", "next"]));
    });

    it("skips a field that a branch leaves untyped", () => {
      const loose = [pages[0], page({ minItems: 2, maxItems: 2 }, { anyOf: [{ type: "integer" }, { type: "object" }] })];
      expect(negativeChecks({ [keyword]: loose }, { entries: [], next: null }).wrongType.has("next")).toBe(false);
    });

    it.each([
      { name: "branches of different shapes", variants: [pages[0], { ...pages[1], required: ["entries"] }] },
      { name: "a branch with a const", variants: [pages[0], page({ minItems: 2 }, { const: 7 })] },
      { name: "a single branch", variants: [pages[0]] },
    ])("adds no checks for $name", ({ variants }) => {
      expect(negativeChecks({ [keyword]: variants }, { entries: [], next: null })).toEqual(empty);
    });
  });

  it("mutates both alternatives of a closed union with unique sole keys", () => {
    const id = { type: "object", required: ["id"], properties: { id: { type: "string" } }, additionalProperties: false };
    const list = { type: "object", required: ["comments"], properties: { comments: { type: "array" } }, additionalProperties: false };
    const schema = { [keyword]: [id, list] };
    expect(negativeChecks(schema, { id: "created" })).toEqual({
      wrongType: new Map([["id", 12345]]), missing: new Set(["id"]),
    });
    expect(negativeChecks(schema, { comments: [] })).toEqual({
      wrongType: new Map([["comments", { wrong: true }]]), missing: new Set(["comments"]),
    });
    expect(negativeChecks({ [keyword]: [id, { ...list, required: [] }] }, { id: "created" })).toEqual(empty);
    expect(negativeChecks({ [keyword]: [id, { ...list, additionalProperties: true }] }, { id: "created" })).toEqual(empty);
    expect(negativeChecks(schema, { id: "created", comments: [] })).toEqual(empty);
  });

  it("uses all shared tags together", () => {
    const scopedBranch = (state: string, scope: string) => {
      const base = branch(state);
      return {
        ...base,
        properties: { ...base.properties, scope: { const: scope } },
        required: [...base.required, "scope"],
      };
    };
    const schema = { [keyword]: [
      scopedBranch("ready", "a"), scopedBranch("ready", "b"), scopedBranch("pending", "c"),
    ] };
    expect(negativeChecks(schema, { ...body, scope: "b" }).missing).toEqual(new Set(["state", "payload", "scope"]));
    expect(negativeChecks(schema, { ...body, scope: "c" })).toEqual(empty);
  });
});

const multipart = (v: Vector) => (v.request as { headers?: Record<string, string> }).headers?.["content-type"]?.startsWith("multipart/") === true;
const successes = vectors.filter((v) => v.response.status < 400 && (v.response as { contentType?: string }).contentType?.startsWith("application/json") === true);

describe("client reader against the migration vectors", () => {
  it("has vectors to read", () => {
    expect(successes.length).toBeGreaterThan(0);
  });

  for (const vector of successes) {
    const id = vector.route as ApiOperationId;
    const { status, body } = vector.response;
    const contentType = (vector.response as { contentType?: string }).contentType ?? "application/json";
    const read = (answer: unknown) => createApi({ baseUrl: BASE_URL, fetchImpl: answering(status, answer, contentType) })(id, inputOf(vector));

    // A multipart upload (the source proof image) is no JSON body: this client does not send it, so there is no answer to read.
    if (multipart(vector)) {
      it(`${id} ${vector.name}: is a multipart upload the client refuses before sending`, async () => {
        expect(await read(body)).toEqual({ ok: false, status: 0, code: "client_rejected" });
      });
      continue;
    }

    it(`${id} ${vector.name}: accepts the valid answer`, async () => {
      expect(await read(body)).toEqual({ ok: true, status, body, headers: {} });
    });

    if (isObject(body)) {
      it(`${id} ${vector.name}: refuses a wrong type and a missing required field`, async () => {
        const { wrongType, missing } = negativeChecks(schemaOf(vector), body);
        const label = `${id} ${vector.name}`;
        if (NO_MUTABLE_FIELDS.has(label)) {
          expect(wrongType.size + missing.size, `${label} is listed as unmutable but has fields to mutate`).toBe(0);
          return;
        }
        expect(wrongType.size + missing.size, `${label} has no field to mutate: fix the vector or list it in NO_MUTABLE_FIELDS`).toBeGreaterThan(0);
        for (const [key, value] of wrongType) {
          expect(await read({ ...body, [key]: value }), `${key} of the wrong type`).toEqual({ ok: false, status, code: "unexpected" });
        }
        for (const key of missing) {
          const { [key]: _removed, ...rest } = body;
          expect(await read(rest), `${key} missing`).toEqual({ ok: false, status, code: "unexpected" });
        }
      });
    }
  }

  it("lists only vectors that exist in NO_MUTABLE_FIELDS", () => {
    const known = new Set(successes.map((v) => `${v.route} ${v.name}`));
    expect([...NO_MUTABLE_FIELDS].filter((label) => !known.has(label)), "stale NO_MUTABLE_FIELDS entries").toEqual([]);
  });

  it("refuses an answer that is not an object where the contract gives one", async () => {
    const objectVectors = successes.filter((v) => !multipart(v) && isObject(v.response.body) && schemaOf(v)?.type === "object");
    let count = 0;
    for (const vector of objectVectors) {
      count += 1;
      const { status } = vector.response;
      const contentType = (vector.response as { contentType?: string }).contentType ?? "application/json";
      const result = await createApi({ baseUrl: BASE_URL, fetchImpl: answering(status, "nope", contentType) })(vector.route as ApiOperationId, inputOf(vector));
      expect(result, `${vector.route} ${vector.name}`).toEqual({ ok: false, status, code: "unexpected" });
    }
    expect(count).toBeGreaterThan(0);
  });
});
