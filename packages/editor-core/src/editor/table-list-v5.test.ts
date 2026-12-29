// @vitest-environment jsdom
// Canonical V5 table and list vectors from Institution_server 1f88be3f,
// server/domain/document/golden-vectors-v5.json. Synthetic examples only.
import { createHash } from "node:crypto";
import { Editor } from "@tiptap/core";
import { expect, it } from "vitest";
import examples from "../document/document/table-list-v5.vectors.json" with { type: "json" };
import { validateDocumentV4, validateDocumentV5 } from "../document/document/validate-v4";
import { numberLabels } from "../lists/ordered-item";
import { canonicalizeJcs, type JcsJsonValue } from "../document/forensics/jcs";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { canonicalToTiptapV5, tiptapToCanonicalV5 } from "./interop-v4";
import { createEditorExtensionsV5 } from "./schema";

it.each(examples.documentsV5)("preserves $name through editing, saving and reopening", ({ value, sha256 }) => {
  const validated = validateDocumentV5(value);
  if (!validated.ok) throw new Error(JSON.stringify(validated.errors));
  const open = (doc: typeof validated.doc) => new Editor({ element: null, extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(doc) as object });
  const first = open(validated.doc);
  try {
    const saved = tiptapToCanonicalV5(first.getJSON());
    if (!saved.ok) throw new Error(JSON.stringify(saved.errors));
    expect(saved.doc).toEqual(value);
    const jcs = canonicalizeJcs(saved.doc as unknown as JcsJsonValue);
    expect(createHash("sha256").update(jcs).digest("hex")).toBe(sha256);
    if (value.nodes[0]!.type === "orderedItem") {
      first.view.dispatch(first.state.tr.insertText("Tekst ", 1));
    } else {
      first.view.dispatch(first.state.tr.setNodeAttribute(0, "title", "Ogled"));
    }
    const changed = tiptapToCanonicalV5(first.getJSON());
    if (!changed.ok) throw new Error(JSON.stringify(changed.errors));
    expect(changed.doc.nodes.slice(1)).toEqual(value.nodes.slice(1));
    const { children: _text, ...fields } = value.nodes[0]! as Record<string, unknown>;
    expect(changed.doc.nodes[0]).toMatchObject(fields);
    const reopened = open(changed.doc);
    try {
      expect(tiptapToCanonicalV5(reopened.getJSON())).toEqual(changed);
    } finally { reopened.destroy(); }
  } finally { first.destroy(); }
});

it.each([...examples.rejectedDocumentsV5, ...examples.rejectedAsV4])("rejects $name with the server's errors", ({ value, errors }) => {
  const checked = value.schemaVersion === 4 ? validateDocumentV4(value) : validateDocumentV5(value);
  expect(checked.ok ? [] : checked.errors.map(e => [e.path, e.code])).toEqual(errors);
});

it("resets the next list and does not lose an explicit sublevel start", () => {
  const validated = validateDocumentV5(examples.documentsV5.at(-1)!.value);
  if (!validated.ok) throw new Error(JSON.stringify(validated.errors));
  const editor = new Editor({ element: null, extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(validated.doc) as object });
  try {
    expect(numberLabels(editor.state.doc).map((item) => item.label)).toEqual(["32767.", "IV.", "1.", "2."]);
  } finally { editor.destroy(); }
});

it.each([{ cellAligns: [] }, { verticalAlign: "" }])("refuses an empty table field instead of dropping it (%o)", (bad) => {
  const validated = validateDocumentV5(examples.documentsV5[0]!.value);
  if (!validated.ok) throw new Error(JSON.stringify(validated.errors));
  const content = canonicalToTiptapV5(validated.doc);
  Object.assign(content.content[0]!.attrs!, bad);
  expect(tiptapToCanonicalV5(content).ok).toBe(false);
});

it("draws each cell's two axes in the editor", () => {
  const test = examples.documentsV5.find(sample => sample.name === "v5-table-cell-aligns")!;
  const parsed = validateDocumentV5(test.value);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(parsed.doc) as object });
  try {
    expect([...editor.view.dom.querySelectorAll<HTMLElement>("th,td")].map(cell =>
      [cell.style.textAlign, cell.style.verticalAlign])).toEqual([
      ["center", "bottom"], ["center", "middle"], ["left", "bottom"], ["right", "top"],
    ]);
  } finally { editor.destroy(); }
});

it("draws the four explicit bullets without writing markers into the text", () => {
  const source = examples.documentsV5.find(test => test.name === "v5-list-styles")!.value;
  const parsed = validateDocumentV5(source);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(parsed.doc) as object });
  try {
    expect([...editor.view.dom.querySelectorAll<HTMLElement>('[data-block="bullet-item"]')].map(item =>
      item.style.listStyleType)).toEqual(['"• "', '"◦ "', '"▪ "', '"– "']);
    expect(tiptapToCanonicalV5(editor.getJSON())).toEqual(parsed);
  } finally { editor.destroy(); }
});

it("leaves all nine implicit bullet levels to CSS alongside explicit styles", () => {
  const source = examples.documentsV5.find(test => test.name === "v5-list-styles")!.value;
  const explicit = source.nodes.filter(node => node.type === "bulletItem");
  const implicit = Array.from({ length: 9 }, (_, level) => ({
    type: "bulletItem", id: "22222222-2222-4222-8222-00000000000" + level,
    ...(level ? { level } : {}), children: [{ type: "text", text: "Stavka", marks: [] }],
  }));
  const parsed = validateDocumentV5({ ...source, nodes: [...implicit, ...explicit.map(node => ({ ...node, level: 8 }))] });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(),
    enableCoreExtensions: V4_CORE_EXTENSIONS, content: canonicalToTiptapV5(parsed.doc) as object });
  try {
    const items = [...editor.view.dom.querySelectorAll<HTMLElement>('[data-block="bullet-item"]')];
    expect(items.map(item => item.getAttribute("data-level"))).toEqual([null, "1", "2", "3", "4", "5", "6", "7", "8", "8", "8", "8", "8"]);
    expect(items.map(item => item.style.listStyleType)).toEqual([...Array(9).fill(""), '"• "', '"◦ "', '"▪ "', '"– "']);
    expect(tiptapToCanonicalV5(editor.getJSON())).toEqual(parsed);
  } finally { editor.destroy(); }
});
