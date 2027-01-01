// OC-343 (contract v5 §2.7.1): the right of use of a picture, read as the server reads it.
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "./edit-step";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

const doc = (schemaVersion: number, more: object) => ({
  schemaVersion,
  sources: [],
  nodes: [{ type: "image", id: "00000000-0000-4000-8000-000000000001", widthPercent: 50, align: "center", landscape: false, ...more }],
});
const codes = (result: { ok: boolean; errors?: readonly { code: string }[] }) => (result.errors ?? []).map((error) => error.code);

describe("usageRight of an image", () => {
  it.each(["own", "licence", "permission", "publicDomain"])("accepts %s and keeps it", (usageRight) => {
    const result = validateDocumentV5(doc(5, { usageRight }));
    expect(result.ok && result.doc.nodes[0]).toMatchObject({ usageRight });
  });

  it("leaves a picture without it as it was", () => {
    const result = validateDocumentV5(doc(5, {}));
    expect(result.ok && result.doc.nodes[0]).not.toHaveProperty("usageRight");
  });

  it.each(["cc-by", "", null, 1, ["own"]])("refuses %j", (usageRight) => {
    expect(codes(validateDocumentV5(doc(5, { usageRight })))).toEqual(["IMAGE_USAGE_RIGHT_INVALID"]);
  });

  it("is not a field of v4", () => {
    expect(codes(validateDocumentV4(doc(4, { usageRight: "own" })))).toEqual(["UNKNOWN_FIELD"]);
  });
});

describe("usageRight of an image in a recorded step", () => {
  const run = (usageRight: unknown, format: string = EDIT_STEP_FORMAT_V5) => parseEditSteps(format, [{
    stepType: "replace",
    from: 3,
    to: 3,
    slice: { content: [{ type: "image", nodeId: null, widthPercent: 50, align: "center", landscape: false, usageRight }] },
  }]);

  it("is kept in v5, refused when unknown and before v5", () => {
    expect(JSON.stringify(run("licence"))).toContain('"usageRight":"licence"');
    expect(run("cc-by").ok).toBe(false);
    expect(run("licence", EDIT_STEP_FORMAT_V4).ok).toBe(false);
  });
});

// srv#2287: the licence of a picture, tidy text of 1 to 100 code points, left out when there is none.
describe("license of an image", () => {
  it.each(["CC BY 4.0", "č".repeat(100)])("accepts %s and keeps it", (license) => {
    const result = validateDocumentV5(doc(5, { license }));
    expect(result.ok && result.doc.nodes[0]).toMatchObject({ license });
  });

  it.each(["", " CC0", "CC0 ", "a".repeat(101), "CC\u0000", null, 1])("refuses %j", (license) => {
    expect(codes(validateDocumentV5(doc(5, { license })))).toEqual(["IMAGE_LICENSE_INVALID"]);
  });

  it("is not a field of v4", () => {
    expect(codes(validateDocumentV4(doc(4, { license: "CC0" })))).toEqual(["UNKNOWN_FIELD"]);
  });

  it("is kept in a recorded step of v5 only", () => {
    const run = (license: unknown, format: string = EDIT_STEP_FORMAT_V5) => parseEditSteps(format, [{
      stepType: "replace",
      from: 3,
      to: 3,
      slice: { content: [{ type: "image", nodeId: null, widthPercent: 50, align: "center", landscape: false, license }] },
    }]);
    expect(JSON.stringify(run("CC0"))).toContain('"license":"CC0"');
    expect(run("").ok).toBe(false);
    expect(run("CC0", EDIT_STEP_FORMAT_V4).ok).toBe(false);
  });
});
