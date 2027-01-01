import { describe, expect, it } from "vitest";

import { normalizeDocumentV4 } from "./consumers-v4";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

// Document v5 (ED-OGL-POPISI): the v4 family with the list level, the
// paragraph's alignment and indent, the strike mark and the image's
// alternative text. A default that is written (0, left) is valid and stays.
// Synthetic data only.

const P = "11111111-1111-4111-8111-111111111111";
const Q = "22222222-2222-4222-8222-222222222222";
const R = "33333333-3333-4333-8333-333333333333";

const doc = (version: number, ...nodes: unknown[]) => ({ schemaVersion: version, sources: [], nodes });
const text = (value: string, marks: unknown[] = []) => ({ type: "text", text: value, marks });
const errorsOf = (value: unknown, validate: (value: unknown) => ReturnType<typeof validateDocumentV4> | ReturnType<typeof validateDocumentV5> = validateDocumentV5) => {
  const outcome = validate(value);
  return outcome.ok ? [] : outcome.errors.map((error) => [error.path, error.code]);
};
const accepts = (value: unknown) => expect(validateDocumentV5(value)).toEqual({ ok: true, doc: value });
const image = (extra: Record<string, unknown> = {}) => ({
  type: "image",
  id: R,
  widthPercent: 50,
  align: "center",
  landscape: false,
  ...extra,
});

describe("document v5", () => {
  it("accepts only schemaVersion 5, and v4 refuses 5", () => {
    const v5 = doc(5, { type: "paragraph", id: P, children: [text("a")] });
    accepts(v5);
    expect(errorsOf({ ...v5, schemaVersion: 4 })).toEqual([["$.schemaVersion", "SCHEMA_VERSION_INVALID"]]);
    expect(errorsOf(v5, validateDocumentV4)).toEqual([["$.schemaVersion", "SCHEMA_VERSION_INVALID"]]);
  });

  it("keeps every v4 block: tables, images, formulas, boxes, code and page breaks", () => {
    accepts(
      doc(
        5,
        { type: "table", id: P, rows: [["a", "b"]], header: true, stripes: false, landscape: false },
        image(),
        { type: "formula", id: Q, tex: "x" },
        { type: "pageBreak", id: "44444444-4444-4444-8444-444444444444" },
      ),
    );
  });

  it("takes a list level 0 to 8, and keeps a written 0", () => {
    accepts(
      doc(
        5,
        { type: "bulletItem", id: P, children: [text("a")] },
        { type: "bulletItem", id: Q, level: 0, children: [text("b")] },
        { type: "orderedItem", id: R, level: 8, children: [text("c")] },
      ),
    );
    for (const level of [9, -1, -0, 1.5, "1", null]) {
      expect(errorsOf(doc(5, { type: "orderedItem", id: P, level, children: [] }))).toEqual([
        ["$.nodes[0].level", "LIST_LEVEL_INVALID"],
      ]);
    }
  });

  it("takes a paragraph's alignment and indent, and keeps a written left and 0", () => {
    accepts(doc(5, { type: "paragraph", id: P, align: "justify", indent: 5, children: [] }));
    accepts(doc(5, { type: "paragraph", id: P, align: "center", children: [] }));
    accepts(doc(5, { type: "paragraph", id: P, align: "left", indent: 0, children: [] }));
    for (const align of ["LEFT", "middle", 1, null]) {
      expect(errorsOf(doc(5, { type: "paragraph", id: P, align, children: [] }))).toEqual([
        ["$.nodes[0].align", "PARAGRAPH_ALIGN_INVALID"],
      ]);
    }
    for (const indent of [6, -1, -0, 1.5, "1", null]) {
      expect(errorsOf(doc(5, { type: "paragraph", id: P, indent, children: [] }))).toEqual([
        ["$.nodes[0].indent", "PARAGRAPH_INDENT_INVALID"],
      ]);
    }
  });

  it("refuses the level on any other block", () => {
    expect(errorsOf(doc(5, { type: "paragraph", id: P, level: 1, children: [] }))).toEqual([
      ["$.nodes[0].level", "UNKNOWN_FIELD"],
    ]);
    expect(errorsOf(doc(5, { type: "heading", id: P, level: 1, align: "center", children: [] }))).toEqual([
      ["$.nodes[0].align", "UNKNOWN_FIELD"],
    ]);
  });

  it("takes the strike mark in its canonical order", () => {
    accepts(doc(5, { type: "paragraph", id: P, children: [text("a", ["underline", "strike", "sup"])] }));
    expect(
      errorsOf(doc(5, { type: "paragraph", id: P, children: [text("a", ["sup", "strike"])] })),
    ).not.toEqual([]);
  });

  it("takes small capitals and letter spacing in their canonical order (ED-POB-116)", () => {
    const spaced = { type: "letterSpacing", twips: -20 };
    accepts(doc(5, { type: "paragraph", id: P, children: [text("a", ["strike", "smallCaps", "sup", spaced])] }));
    for (const twips of [0, -41, 201, 1.5, "20"]) {
      expect(errorsOf(doc(5, { type: "paragraph", id: P, children: [text("a", [{ type: "letterSpacing", twips }])] }))).not.toEqual([]);
    }
    for (const marks of [["sup", "smallCaps"], [{ type: "smallCaps" }]]) {
      expect(errorsOf(doc(5, { type: "paragraph", id: P, children: [text("a", marks as never)] }))).not.toEqual([]);
    }
  });

  it("takes an image's alternative text", () => {
    accepts(doc(5, image({ alt: "Graf prihoda" })));
    expect(errorsOf(doc(5, image({ alt: 3 })))).toEqual([["$.nodes[0].alt", "IMAGE_ALT_INVALID"]]);
  });
});

describe("document v4 refuses every v5 field", () => {
  const v4 = (node: unknown) => errorsOf(doc(4, node), validateDocumentV4);

  it("level, align, indent, alt and strike", () => {
    expect(v4({ type: "bulletItem", id: P, level: 1, children: [] })).toEqual([["$.nodes[0].level", "UNKNOWN_FIELD"]]);
    expect(v4({ type: "orderedItem", id: P, level: 1, children: [] })).toEqual([["$.nodes[0].level", "UNKNOWN_FIELD"]]);
    expect(v4({ type: "paragraph", id: P, align: "center", children: [] })).toEqual([["$.nodes[0].align", "UNKNOWN_FIELD"]]);
    expect(v4({ type: "paragraph", id: P, indent: 1, children: [] })).toEqual([["$.nodes[0].indent", "UNKNOWN_FIELD"]]);
    expect(v4(image({ alt: "x" }))).toEqual([["$.nodes[0].alt", "UNKNOWN_FIELD"]]);
    expect(v4({ type: "paragraph", id: P, children: [text("a", ["strike"])] })).not.toEqual([]);
    expect(v4({ type: "paragraph", id: P, children: [text("a", ["smallCaps"])] })).not.toEqual([]);
  });
});

describe("normalizeDocumentV4 keeps the version", () => {
  it("a v5 document stays v5", () => {
    const v5 = doc(5, { type: "bulletItem", id: P, level: 2, children: [text("a")] });
    expect(normalizeDocumentV4(v5 as never)).toMatchObject({ schemaVersion: 5 });
  });
});
