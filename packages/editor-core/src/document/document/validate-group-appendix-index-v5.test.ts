// Contract v5 §2.7.2 (picture group), the appendix mark of a heading and the index mark, read as the server reads them.
import { describe, expect, it } from "vitest";

import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "./edit-step";
import { validateDocumentV4, validateDocumentV5 } from "./validate-v4";

const ID = "00000000-0000-4000-8000-000000000001";
const GROUP = { id: "00000000-0000-4000-8000-0000000000aa", columns: 2, title: "Dvije sheme" };
const image = (more: object) => ({ type: "image", id: ID, widthPercent: 50, align: "center", landscape: false, ...more });
const heading = (more: object) => ({ type: "heading", id: ID, level: 1, children: [{ type: "text", text: "Upitnik", marks: [] }], ...more });
const marked = (mark: unknown, type = "paragraph") => ({ type, id: ID, children: [{ type: "text", text: "pojam", marks: [mark] }] });
const doc = (node: object, schemaVersion = 5) => ({ schemaVersion, sources: [], nodes: [node] });
const codes = (result: { ok: boolean; errors?: readonly { code: string }[] }) => (result.errors ?? []).map((error) => error.code);
const kept = (node: object) => {
  const result = validateDocumentV5(doc(node));
  return result.ok ? result.doc.nodes[0] : codes(result);
};

describe("picture group", () => {
  it("is kept, with or without a title", () => {
    expect(kept(image({ group: GROUP }))).toMatchObject({ group: GROUP });
    expect(kept(image({ group: { id: GROUP.id, columns: 3 } }))).toMatchObject({ group: { id: GROUP.id, columns: 3 } });
  });

  it.each([null, "a", {}, { ...GROUP, columns: 4 }, { ...GROUP, id: "x" }, { ...GROUP, title: " " }])("refuses %j", (group) => {
    expect(kept(image({ group }))).toEqual(["IMAGE_GROUP_INVALID"]);
  });

  it("takes no other key, no text beside it, and is not a field of v4", () => {
    expect(kept(image({ group: { ...GROUP, rows: 2 } }))).toEqual(["UNKNOWN_FIELD"]);
    expect(kept(image({ align: "left", wrap: true, group: GROUP }))).toEqual(["IMAGE_WRAP_INVALID"]);
    expect(codes(validateDocumentV4(doc(image({ group: GROUP }), 4)))).toEqual(["UNKNOWN_FIELD"]);
  });
});

describe("unnumbered chapter", () => {
  it("is kept on level 1", () => {
    expect(kept(heading({ unnumbered: true }))).toMatchObject({ unnumbered: true });
    expect(kept(heading({}))).not.toHaveProperty("unnumbered");
  });

  it.each([{ unnumbered: false }, { unnumbered: null }, { unnumbered: true, level: 2 }, { unnumbered: true, appendix: true }])("refuses %j", (more) => {
    expect(kept(heading(more))).toEqual(["HEADING_UNNUMBERED_INVALID"]);
  });

  it("is not a field of v4", () => {
    expect(codes(validateDocumentV4(doc(heading({ unnumbered: true }), 4)))).toEqual(["UNKNOWN_FIELD"]);
  });
});

describe("appendix heading", () => {
  it("is kept on level 1", () => {
    expect(kept(heading({ appendix: true }))).toMatchObject({ appendix: true });
    expect(kept(heading({}))).not.toHaveProperty("appendix");
  });

  it.each([{ appendix: false }, { appendix: null }, { appendix: true, level: 2 }])("refuses %j", (more) => {
    expect(kept(heading(more))).toEqual(["HEADING_APPENDIX_INVALID"]);
  });

  it("is not a field of v4", () => {
    expect(codes(validateDocumentV4(doc(heading({ appendix: true }), 4)))).toEqual(["UNKNOWN_FIELD"]);
  });
});

describe("index mark", () => {
  const full = { type: "indexTerm", term: "Pojam", sub: "ogledni", see: "Primjer", seeAlso: "Uzorak" };

  it("is kept, with or without attributes", () => {
    expect(kept(marked(full))).toMatchObject({ children: [{ marks: [full] }] });
    expect(kept(marked({ type: "indexTerm" }))).toMatchObject({ children: [{ marks: [{ type: "indexTerm" }] }] });
  });

  // The same examples as the server's (srv#2256).
  const refused = [
    "a\ud800b", "a\udc00", "a\u202eb", "a\u200bb", "a\ufeffb", "a\u2028b", "a\u2029b", "a\ufffeb", "a\uffffb",
    "a\nb", "a\tb", "a\u00adb", " ", "x".repeat(201),
  ];

  it.each([...refused, null, 1])("refuses the term %j", (term) => {
    for (const key of ["term", "sub", "see", "seeAlso"]) {
      expect(kept(marked({ type: "indexTerm", [key]: term }))).toEqual(["MARK_ATTRIBUTE_INVALID"]);
    }
  });

  it.each(["Pojam", "č ć ž", "a b", "😀", "x".repeat(200)])("takes the term %j", (term) => {
    expect(kept(marked({ type: "indexTerm", term }))).toMatchObject({ children: [{ marks: [{ term }] }] });
  });

  it("is not a mark of v4", () => {
    expect(codes(validateDocumentV4(doc(marked(full), 4)))).toEqual(["MARK_INVALID"]);
  });
});

describe("the three fields in a recorded step", () => {
  const run = (node: object, format: string = EDIT_STEP_FORMAT_V5) =>
    parseEditSteps(format, [{ stepType: "replace", from: 0, to: 0, slice: { content: [node] } }]);
  const picture = { ...image({ group: GROUP }), id: undefined, nodeId: null };
  delete picture.id;
  const title = (appendix: unknown, level = 1) => ({ type: "heading", attrs: { nodeId: null, level, appendix }, content: [{ type: "text", text: "Upitnik" }] });
  const attrs = { term: "Kompost", seeAlso: "Tlo" };
  const text = (more: object) => ({ type: "paragraph", attrs: { nodeId: null, variantGroup: null, align: null, indent: null }, content: [{ type: "text", text: "pojam", marks: [{ type: "indexTerm", attrs: more }] }] });

  it("keeps them in v5 and leaves a null appendix out", () => {
    expect(JSON.stringify(run(picture))).toContain('"columns":2');
    expect(JSON.stringify(run(title(true)))).toContain('"appendix":true');
    const plain = run(title(null));
    expect(plain.ok).toBe(true);
    expect(JSON.stringify(plain)).not.toContain("appendix");
    expect(JSON.stringify(run(text(attrs)))).toContain('"term":"Kompost"');
  });

  it("refuses bad values and every one of them before v5", () => {
    expect(run(title(false)).ok).toBe(false);
    expect(run(title(true, 2)).ok).toBe(false);
    expect(run(text({ ...attrs, term: " " })).ok).toBe(false);
    for (const node of [picture, title(true), text(attrs)]) expect(run(node, EDIT_STEP_FORMAT_V4).ok).toBe(false);
  });

  it.each([{}, { term: "a" }, attrs])("reads an index entry as the server does, absent fields absent: %j", (given) => {
    const result = run(text(given));
    expect(result.ok && JSON.stringify(result.steps)).toContain(`"attrs":${JSON.stringify(given, Object.keys(given).sort())},"type":"indexTerm"`);
  });

  it("refuses null for a field of an index entry, as the server does", () => {
    expect(run(text({ term: "a", sub: null })).ok).toBe(false);
  });
});
