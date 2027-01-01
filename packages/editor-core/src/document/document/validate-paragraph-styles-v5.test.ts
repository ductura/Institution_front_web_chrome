import { describe, expect, it } from "vitest";

import { contentEqualV4, documentsEqualV4, normalizeDocumentV4 } from "./consumers-v4";
import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "./edit-step";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

// The named paragraph styles of document v5 (contract v5 §2.24), the matrix of
// the server's validator, without what the web does not have yet (textColor
// and definition). Synthetic data only.

const P = "11111111-1111-4111-8111-111111111111";
const Q = "22222222-2222-4222-8222-222222222222";
const PATH = "$.paragraphStyles";
const styleId = (n: number) => `77777777-7777-4777-8777-${String(n).padStart(12, "0")}`;

const paragraph = (own: object = {}) => ({ type: "paragraph", id: P, ...own, children: [] });
const doc = (...nodes: unknown[]) => ({ schemaVersion: 5, sources: [], nodes });
const style = (fields: object = {}) => ({ id: styleId(1), name: "Istaknuto", ...fields });
const withStyles = (paragraphStyles: unknown, own: object = {}) => ({ ...doc(paragraph(own)), paragraphStyles });
const errorsOf = (value: unknown, validate: typeof validateDocumentV4 | typeof validateDocumentV5 = validateDocumentV5) => {
  const outcome = validate(value);
  return outcome.ok ? [] : outcome.errors.map((error) => [error.path, error.code]);
};
const accepts = (value: unknown) => expect(validateDocumentV5(value)).toEqual({ ok: true, doc: value });
const refusesField = (fields: object, field: string, code: string) =>
  expect(errorsOf(withStyles([style(fields)])), JSON.stringify(fields)).toEqual([[`${PATH}[0].${field}`, code]]);

describe("the paragraph styles of the student (§2.24)", () => {
  it("takes 1 to 50 styles and returns them in their order", () => {
    const many = (count: number) => Array.from({ length: count }, (_, n) => style({ id: styleId(count - n), name: `Stil ${n}` }));
    accepts(withStyles(many(50)));
    for (const bad of [[], many(51), {}, null, "x", 1]) {
      expect(errorsOf(withStyles(bad))).toEqual([[PATH, "PARAGRAPH_STYLES_INVALID"]]);
    }
    for (const item of [null, "x", [style()]]) {
      expect(errorsOf(withStyles([item]))).toEqual([[`${PATH}[0]`, "PARAGRAPH_STYLES_INVALID"]]);
    }
  });

  it("takes every formatting it may give, and refuses the rest by its own rule", () => {
    accepts(withStyles([style({
      align: "justify",
      indent: 5,
      layout: { spaceAfter: 120, shading: "yellow" },
      marks: ["bold", "italic", "underline", "smallCaps", { type: "letterSpacing", twips: 20 }],
    })]));
    refusesField({ align: "start" }, "align", "PARAGRAPH_ALIGN_INVALID");
    refusesField({ indent: 6 }, "indent", "PARAGRAPH_INDENT_INVALID");
    refusesField({ layout: {} }, "layout", "LAYOUT_INVALID");
    // The font and the size are the faculty's.
    for (const field of ["font", "size", "basedOn"]) refusesField({ [field]: "x" }, field, "UNKNOWN_FIELD");
    for (const marks of [[], null, "bold"]) refusesField({ marks }, "marks", "PARAGRAPH_STYLE_MARKS_INVALID");
    for (const mark of ["strike", "sup", { type: "link", href: "https://example.org/" }]) {
      refusesField({ marks: ["bold", mark] }, "marks[1]", "PARAGRAPH_STYLE_MARKS_INVALID");
    }
    refusesField({ marks: ["bold", "bold"] }, "marks[1]", "MARKS_DUPLICATE");
  });

  it("takes a lowercase UUID v4 as the id, each once", () => {
    for (const bad of ["Istaknuto", styleId(1).replace("-4", "-1"), "", null, 1]) {
      refusesField({ id: bad }, "id", "PARAGRAPH_STYLE_ID_INVALID");
    }
    expect(errorsOf(withStyles([style(), style({ name: "Drugi" })]))).toEqual([[`${PATH}[1].id`, "PARAGRAPH_STYLE_ID_INVALID"]]);
  });

  it("takes a name of 1 to 60 code points that Word can hold, each once however it is typed", () => {
    for (const name of ["a", "\u{1F600}".repeat(60), "Čista crta (2)"]) accepts(withStyles([style({ name })]));
    for (const name of ["", " a", "a ", "x".repeat(61), "a\nb", "a,b", "a;b", "a\\b", "{a}", "a\u2028b", "\ud800", null, 1]) {
      refusesField({ name }, "name", "PARAGRAPH_STYLE_NAME_INVALID");
    }
    for (const [first, second] of [["Isticak", "ISTICAK"], ["\u010d", "c\u030c"]]) {
      expect(errorsOf(withStyles([style({ name: first }), style({ id: styleId(2), name: second })])))
        .toEqual([[`${PATH}[1].name`, "PARAGRAPH_STYLE_NAME_INVALID"]]);
    }
  });

  it("lets a paragraph, also in a box, name a style, also one that is gone", () => {
    accepts(withStyles([style()], { style: styleId(1), align: "left", indent: 0 }));
    accepts(doc(paragraph({ style: styleId(9) })));
    accepts(doc({ type: "box", id: Q, kind: "remark", children: [paragraph({ style: styleId(9) })] }));
    // The part of a definition is a style of its own, as on the server.
    expect(errorsOf(doc(paragraph({ style: styleId(1), definition: "term" })))).toEqual([["$.nodes[0].style", "PARAGRAPH_STYLE_INVALID"]]);
    for (const bad of ["Istaknuto", "", null, 1]) {
      expect(errorsOf(doc(paragraph({ style: bad })))).toEqual([["$.nodes[0].style", "PARAGRAPH_STYLE_INVALID"]]);
    }
    expect(errorsOf(doc({ type: "quote", id: P, style: styleId(1), children: [] })))
      .toEqual([["$.nodes[0].style", "UNKNOWN_FIELD"]]);
  });

  it("is part of the content: kept by normalizing, seen by equality, unknown to v4", () => {
    const styled = validateDocumentV5(withStyles([style()], { style: styleId(1) }));
    const plain = validateDocumentV5(doc(paragraph()));
    if (!styled.ok || !plain.ok) throw new Error("the documents are valid");
    expect(normalizeDocumentV4(styled.doc)).toEqual(styled.doc);
    expect(normalizeDocumentV4(plain.doc)).not.toHaveProperty("paragraphStyles");
    expect(documentsEqualV4(styled.doc, plain.doc)).toBe(false);
    expect(contentEqualV4(styled.doc, plain.doc)).toBe(false);
    expect(errorsOf({ ...styled.doc, schemaVersion: 4 }, validateDocumentV4)).toEqual([
      [PATH, "UNKNOWN_FIELD"],
      ["$.nodes[0].style", "UNKNOWN_FIELD"],
    ]);
  });

  it("is set by a step of a v5 work only, checked as the document is", () => {
    const set = (paragraphStyles: unknown) => [{ stepType: "paragraphStylesSet", paragraphStyles }];
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, set([style()]))).toMatchObject({ ok: true });
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, [{ stepType: "paragraphStylesSet", removedSha256: "a".repeat(64) }])).toMatchObject({ ok: true });
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, set([style({ name: "a,b" })]))).toMatchObject({ ok: false });
    expect(parseEditSteps(EDIT_STEP_FORMAT_V5, set([]))).toMatchObject({ ok: false });
    expect(parseEditSteps(EDIT_STEP_FORMAT_V4, set([style()]))).toMatchObject({ ok: false });
  });
});
