// ED-POB-142 (srv contract v5 §2.28, §2.29): the scale and the marks of a picture, read as the server reads them. Synthetic data only.
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "./edit-step";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

const attachment = { attachmentId: "00000000-0000-4000-8000-000000000007", attachmentSha256: "b".repeat(64) };
const doc = (schemaVersion: number, more: object, file: object = attachment) => ({
  schemaVersion,
  sources: [],
  nodes: [{ type: "image", id: "00000000-0000-4000-8000-000000000001", widthPercent: 50, align: "center", landscape: false, ...file, ...more }],
});
const errors = (result: ReturnType<typeof validateDocumentV4> | ReturnType<typeof validateDocumentV5>) =>
  result.ok ? [] : result.errors.map((error) => `${error.path.replace("$.", "").replace("nodes[0].", "")} ${error.code}`);
const at = { x: 500, y: 9500 };
const box = { x: 100, y: 200, width: 100, height: 100 };
const scale = { width: 2500, unit: "um" };
const color = "red";
const arrow = { kind: "arrow", color, from: { x: 0, y: 0 }, to: { x: 10000, y: 10000 } };
const bar = { kind: "scaleBar", color, at, length: 2500 };
const marks = [
  arrow,
  { kind: "number", color, at, value: 99 },
  { kind: "text", color, at, text: "č".repeat(120) },
  { kind: "dimension", color, from: at, to: { x: 501, y: 9500 }, text: "2 µm" },
  bar,
  { kind: "detail", color, source: box, target: { x: 9900, y: 0, width: 100, height: 10000 } },
];

describe("scale and marks of an image", () => {
  it("keeps every kind, in the order drawn", () => {
    const result = validateDocumentV5(doc(5, { scale, annotations: marks }));
    expect(result.ok && result.doc.nodes[0]).toMatchObject({ scale, annotations: marks });
  });

  it("leaves a picture without them as it was", () => {
    const result = validateDocumentV5(doc(5, {}));
    const node = result.ok && result.doc.nodes[0];
    expect(node).not.toHaveProperty("scale");
    expect(node).not.toHaveProperty("annotations");
  });

  it.each([null, {}, { width: 0, unit: "mm" }, { width: 1.5, unit: "mm" }, { width: 1_000_000_001, unit: "mm" }, { width: 1, unit: "dm" }, { width: 1 }])(
    "refuses the scale %j",
    (value) => expect(errors(validateDocumentV5(doc(5, { scale: value })))).toEqual(["scale IMAGE_SCALE_INVALID"]),
  );

  it.each([null, [], "arrow", Array.from({ length: 41 }, () => arrow)])("refuses the list %#", (annotations) => {
    expect(errors(validateDocumentV5(doc(5, { annotations })))).toEqual(["annotations IMAGE_ANNOTATIONS_INVALID"]);
  });

  it.each([
    null,
    { ...arrow, kind: "circle" },
    { ...arrow, color: "black" },
    { ...arrow, to: arrow.from },
    { ...arrow, to: { x: 10001, y: 0 } },
    { kind: "number", color, at, value: 100 },
    { kind: "text", color, at, text: "dva\nretka" },
    { kind: "text", color, at, text: " rub" },
    { kind: "text", color, at, text: "a".repeat(121) },
    { kind: "dimension", color, from: at, to: { x: 1, y: 1 }, text: "a".repeat(61) },
    { ...bar, length: 2501 },
    { kind: "detail", color, source: box, target: { x: 9901, y: 0, width: 100, height: 100 } },
    { kind: "detail", color, source: { ...box, width: 99 }, target: box },
  ])("refuses the mark %j", (mark) => {
    expect(errors(validateDocumentV5(doc(5, { scale, annotations: [mark] })))).toEqual(["annotations[0] IMAGE_ANNOTATION_INVALID"]);
  });

  it("refuses an extra key of the scale and of a mark", () => {
    expect(errors(validateDocumentV5(doc(5, { scale: { ...scale, x: 1 } })))).toEqual(["scale.x UNKNOWN_FIELD"]);
    expect(errors(validateDocumentV5(doc(5, { annotations: [{ ...arrow, text: "a" }] })))).toEqual(["annotations[0].text UNKNOWN_FIELD"]);
  });

  it("needs the scale for a scale bar and a file for both", () => {
    expect(errors(validateDocumentV5(doc(5, { annotations: [bar] })))).toEqual(["annotations[0] IMAGE_ANNOTATION_INVALID"]);
    expect(errors(validateDocumentV5(doc(5, { scale, annotations: [arrow] }, {})))).toEqual([
      "scale IMAGE_SCALE_INVALID",
      "annotations IMAGE_ANNOTATIONS_INVALID",
    ]);
  });

  it("are not fields of v4", () => {
    expect(errors(validateDocumentV4(doc(4, { scale, annotations: [arrow] })))).toEqual(["scale UNKNOWN_FIELD", "annotations UNKNOWN_FIELD"]);
  });

  it("are kept in a recorded step of v5 only", () => {
    const run = (more: object, format: string = EDIT_STEP_FORMAT_V5) => parseEditSteps(format, [{
      stepType: "replace",
      from: 3,
      to: 3,
      slice: { content: [{ type: "image", nodeId: null, widthPercent: 50, align: "center", landscape: false, ...attachment, ...more }] },
    }]);
    expect(JSON.stringify(run({ scale, annotations: [bar] }))).toContain('"kind":"scaleBar"');
    expect(run({ annotations: [bar] }).ok).toBe(false);
    expect(run({ scale, annotations: [bar] }, EDIT_STEP_FORMAT_V4).ok).toBe(false);
  });
});
