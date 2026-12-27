// @vitest-environment jsdom
// ED-CIJELI (C-45): the in-text label of a citation, with and without "cit. prema"; every value is invented.
import { getSchema } from "@tiptap/core";
import { EditorState, TextSelection } from "@tiptap/pm/state";
import type { DOMSerializer } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { FOOTNOTE_CITED, pastedCitations, UNLISTED_CITATION } from "../../../../../editor-core/src/editor/paste-citations";
import { drawnCitations, MISSING_SOURCE } from "./citation-text";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { citationRange } from "@/components/editor/citations/citation-document";
import { citationLabelPlugin, citationLabels, citationPreview } from "./citation-labels";

const schema = getSchema(createEditorExtensionsV3());
const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const book = (id: string, name: string, year: number) => ({ id, type: "book", authors: [{ kind: "organization", name }], year, title: `Ogledni naslov ${name}`, place: "Ogledni grad", publisher: "Ogledni nakladnik" });
const doc = (cites: Record<string, unknown>[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
  { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: cites.flatMap((c) => [{ type: "citation", attrs: c }, { type: "text", text: " x" }]) },
] });
const style = citationStyleOf(DEFAULT_STYLE_ID)!;

describe("citationLabels", () => {
  it("draws the plain citation and puts 'cit. prema' inside the brackets", () => {
    const labels = citationLabels(doc([{ sourceId: A, locator: null }, { sourceId: A, locator: null, via: "Beta, 1973" }]), style);
    expect(labels).toHaveLength(2);
    expect(labels[0]!.text).toMatch(/^\(.*Alfa.*2020.*\)$/);
    expect(labels[1]!.text).toContain("cit. prema");
    expect(labels[1]!.text.startsWith("(Beta, 1973, cit. prema")).toBe(true);
  });
  it("in the footnote system numbers citations and plain footnotes together, missing sources included (C-63)", () => {
    const d = schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } }, { type: "text", text: " x" },
        { type: "footnote", attrs: { text: "Ogledna bilješka" } },
        { type: "citation", attrs: { sourceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", locator: null } },
      ] },
    ] });
    const labels = citationLabels(d, style, true);
    expect(labels.map((l) => l.text)).toEqual(["1", "3"]);
    expect(labels.every((l) => !l.missing)).toBe(true);
  });
  it("marks a citation of an unknown source as missing and a document without citations has no labels", () => {
    const labels = citationLabels(doc([{ sourceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", locator: null }]), style);
    expect(labels[0]).toMatchObject({ missing: true, text: "(izvor nije u popisu)" });
    expect(citationLabels(doc([]), style)).toEqual([]);
  });
  it("joins touching citations into one bracket, and leaves separated or missing ones alone (B39, jn/jp)", () => {
    const touching = schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } }, { type: "citation", attrs: { sourceId: B, locator: null } },
        { type: "text", text: " x" }, { type: "citation", attrs: { sourceId: A, locator: null } },
      ] },
    ] });
    const labels = citationLabels(touching, style);
    expect(labels[0]!.text).toMatch(/^\(.*Alfa.*2020$/);
    expect(labels[1]!.text).toMatch(/^; .*Beta.*1973\)$/);
    expect(labels[2]!.text).toMatch(/^\(.*Alfa.*2020\)$/);
    const missing = citationLabels(schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } }, { type: "citation", attrs: { sourceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", locator: null } },
      ] },
    ] }), style);
    expect(missing.map((l) => l.text.startsWith("(") && l.text.endsWith(")"))).toEqual([true, true]);
  });
  it("joins a run of three touching citations into one bracket", () => {
    const d = schema.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } },
        { type: "citation", attrs: { sourceId: B, locator: null } },
        { type: "citation", attrs: { sourceId: A, locator: "12" } },
        { type: "text", text: " x" },
      ] },
    ] });
    const text = citationLabels(d, style).map((l) => l.text).join("");
    expect(text.startsWith("(")).toBe(true);
    expect(text.endsWith(")")).toBe(true);
    expect(text.match(/[()]/g)).toEqual(["(", ")"]);
    expect(text.split("; ")).toHaveLength(3);
    // On the sheet the semicolon stands in the box of the citation before it, so no line can start with one.
    const drawn = drawnCitations(citationLabels(d, style).map((l) => l.text));
    expect(drawn.join("")).toBe(text);
    expect(drawn.map((label) => label.endsWith("; "))).toEqual([true, true, false]);
    expect(drawn.some((label) => /^[;\s]/u.test(label))).toBe(false);
  });});

describe("citationPreview", () => {
  const at = (footnote: boolean, cites: Record<string, unknown>[], pos: number) => {
    const d = doc(cites);
    return EditorState.create({ doc: d, selection: TextSelection.create(d, pos), plugins: [citationLabelPlugin(() => style, () => footnote, () => "Ogledni stil")] });
  };
  const preview = (state: EditorState, id: string, page = "", via = "") => citationPreview(state, citationRange(state)!, id, page, via);

  it("reads as the citation will in the text, with its page and secondary source, and writes nothing", () => {
    const state = at(false, [{ sourceId: A, locator: null }], 4);
    const before = JSON.stringify(state.doc.toJSON());
    expect(preview(state, B, "47")).toMatchObject({ text: expect.stringMatching(/^\(.*Beta.*1973.*47.*\)$/), styleName: "Ogledni stil" });
    expect(preview(state, A, "", "Beta, 1973")!.text.startsWith("(Beta, 1973, cit. prema")).toBe(true);
    expect(JSON.stringify(state.doc.toJSON())).toBe(before);
  });
  it("shows whole brackets beside another citation and the note number in the footnote system", () => {
    const beside = preview(at(false, [{ sourceId: A, locator: null }], 2), B)!.text;
    expect(beside).toMatch(/^\(.*Beta.*\)$/);
    expect(beside).not.toContain(";");
    expect(preview(at(true, [{ sourceId: A, locator: null }], 4), B)!.text).toBe("2");
  });
  it("is unknown without the label plugin and for a source that is not in the work", () => {
    const d = doc([]);
    expect(preview(EditorState.create({ doc: d, selection: TextSelection.create(d, 1) }), A)).toBeNull();
    expect(preview(at(false, [], 1), "dddddddd-dddd-4ddd-8ddd-dddddddddddd")).toBeNull();
  });
});

describe("the text of a citation in a copy (ED-POB-37)", () => {
  type Spec = [string, Record<string, string>, string];
  const copied = (d: ReturnType<typeof doc>, footnote = false, shown = style) => {
    const plugin = citationLabelPlugin(() => shown, () => footnote, () => null, schema);
    plugin.spec.view!({ state: EditorState.create({ doc: d }) } as never);
    const write = (plugin.props.clipboardSerializer as DOMSerializer).nodes.citation!;
    const out: Spec[] = [];
    d.descendants((node) => { if (node.type.name === "citation") out.push(write(node) as unknown as Spec); });
    return out;
  };
  it("is whole for each citation, in the footnote system too, and stays inside the span of the citation", () => {
    const d = doc([{ sourceId: A, locator: "12" }, { sourceId: B, locator: null }]);
    for (const footnote of [false, true]) {
      const [first, second] = copied(d, footnote);
      expect(first![1]).toMatchObject({ "data-citation": "", "data-source-id": A, "data-locator": "12" });
      expect(first![2]).toMatch(/^\(.*Alfa.*2020.*12.*\)$/);
      expect(second![2]).toMatch(/^\(.*Beta.*1973\)$/);
    }
  });
  it.each(["ieee", "vancouver"])("is the author and the year in the numeric style %s, never its number, so a paste does not point at another source", (id) => {
    const numeric = citationStyleOf(id)!;
    const d = doc([{ sourceId: A, locator: null }, { sourceId: B, locator: "12" }, { sourceId: A, locator: "7", via: "Gama, 1999" }]);
    expect(citationLabels(d, numeric)[0]!.text).toMatch(/^[[(]1[\])]$/);
    const texts = copied(d, false, numeric).map(([, , text]) => text);
    expect(texts).toEqual(["(Alfa, 2020)", "(Beta, 1973, str. 12)", "(Gama, 1999, cit. prema Alfa, 2020, str. 7)"]);
    const pasted = (...parts: string[]) => {
      const box = document.createElement("div");
      box.innerHTML = pastedCitations(`<p>${parts.map((text) => `<span data-citation="" data-source-id="${A}">${text}</span>`).join("")}</p>`, () => false);
      return box.textContent;
    };
    expect(pasted(texts[1]!)).toBe("(Beta, 1973, str. 12)");
    expect(pasted(texts[0]!, texts[1]!)).toBe("(Alfa, 2020; Beta, 1973, str. 12)");
  });
  it("is empty for a source the work does not list, which the paste then says in the words of the sheet", () => {
    expect(copied(doc([{ sourceId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", locator: null }]))[0]![2]).toBe("");
    expect(UNLISTED_CITATION).toBe(MISSING_SOURCE);
  });
  it("goes beside the content of a formatted footnote, in its order, and leaves the texts of the body as they were", () => {
    const four = getSchema(createEditorExtensionsV4());
    const note = [{ type: "citation", sourceId: B, locator: "3" }, { type: "text", text: "Usp.", marks: [] }, { type: "citation", sourceId: A }];
    const d = four.nodeFromJSON({ type: "doc", attrs: { sources: [book(A, "Alfa", 2020), book(B, "Beta", 1973)] }, content: [
      { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" }, content: [
        { type: "citation", attrs: { sourceId: A, locator: null } }, { type: "footnote", attrs: { text: "Usp.", content: note } }, { type: "footnote", attrs: { text: "Obična." } },
      ] },
    ] });
    const plugin = citationLabelPlugin(() => style, () => true, () => null, four);
    plugin.spec.view!({ state: EditorState.create({ doc: d }) } as never);
    const box = document.createElement("div");
    box.append((plugin.props.clipboardSerializer as DOMSerializer).serializeFragment(d.content));
    const [formatted, simple] = box.querySelectorAll("[data-footnote]");
    expect(JSON.parse(formatted!.getAttribute(FOOTNOTE_CITED)!)).toEqual(["(Beta, 1973: 3)", "(Alfa, 2020)"]);
    expect(JSON.parse(formatted!.getAttribute("data-content")!)).toEqual(note);
    expect(simple!.hasAttribute(FOOTNOTE_CITED)).toBe(false);
    expect(box.querySelector("[data-citation]")!.textContent).toBe("(Alfa, 2020)");
  });
});
