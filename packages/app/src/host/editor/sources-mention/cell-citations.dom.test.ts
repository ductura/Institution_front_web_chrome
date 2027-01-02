// @vitest-environment jsdom
// Contract v5 §2.38 (R-79): the sheet shows, counts, copies and removes the citation of a table cell. Every value is a sample.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showCitation } from "@/components/editor/citations/show-citation";
import { citedBefore } from "@/components/editor/citations/citation-recent";
import { workText } from "@/components/editor/work-text";
import { sourceIdsOn } from "@/domain/citation/cited-on";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { tiptapToCanonicalV5 } from "../../../../../editor-core/src/editor/interop-v4";
import { CELL_CITATIONS, UNLISTED_CITATION } from "../../../../../editor-core/src/editor/paste-citations";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { mergeSourcesTransaction } from "../bibliography/student/duplicates";
import { citePlaces } from "../bibliography/student/bibliography-model";
import { planChapters } from "../bibliography/student/source-plan";
import { citationStyleOf, DEFAULT_STYLE_ID, footnoteStyle } from "../citation-styles/catalog";
import { uncitedSources } from "../status/status-model";
import { beforePlainCopy, citationLabelPlugin, citationLabels } from "./citation-labels";
import { MISSING_SOURCE } from "./citation-text";
import { citationCount, citedSourcesIn, removeSourceTransaction } from "./mention-model";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ALFA = id(901), BETA = id(902), GAMA = id(903);
const book = (source: string, family: string) => ({ id: source, type: "book", authors: [{ kind: "person", family, given: "Ana" }], year: 2019, title: `Ogledni naslov ${family}`, place: "Zagreb", publisher: "Naklada Proba" });
const SOURCES = [book(ALFA, "Alfa"), book(BETA, "Beta"), book(GAMA, "Gama")];
const CITED = [{ row: 0, column: 1, sourceId: ALFA }, { row: 1, column: 1, sourceId: BETA, locator: "4" }];
const table = (attrs: object = {}): JSONContent => ({ type: "table", attrs: { nodeId: id(2), rows: [["Mjera", "Iznos"], ["Red", "12"]], header: true, stripes: false, landscape: false, cellCitations: CITED, ...attrs } });
const paragraph = (n: number, text: string, sourceId?: string): JSONContent => ({ type: "paragraph", attrs: { nodeId: id(n) }, content: [{ type: "text", text }, ...(sourceId ? [{ type: "citation", attrs: { sourceId, locator: null } }] : [])] });
const STYLE = citationStyleOf(DEFAULT_STYLE_ID)!;

const open: Editor[] = [];
afterEach(() => { for (const editor of open.splice(0)) { const box = editor.options.element as HTMLElement; editor.destroy(); box.remove(); } });
function sheet(blocks: JSONContent[] = [paragraph(1, "Prije", ALFA), table(), paragraph(3, "Poslije", BETA)], sources: object[] = SOURCES, footnotes = false): Editor {
  const element = document.body.appendChild(document.createElement("div"));
  const editor = new Editor({ element, enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV5(), content: { type: "doc", attrs: { sources }, content: blocks } });
  const style = footnotes ? footnoteStyle() : STYLE;
  editor.registerPlugin(citationLabelPlugin(() => style, () => footnotes, () => null, editor.schema), beforePlainCopy);
  open.push(editor);
  return editor;
}
const tableIn = (editor: Editor) => {
  let found: { pos: number; attrs: Record<string, unknown> } | undefined;
  editor.state.doc.forEach((node, pos) => { if (node.type.name === "table") found ??= { pos, attrs: node.attrs }; });
  return found!;
};
const cell = (editor: Editor, row: number, column: number) => editor.view.dom.querySelector<HTMLElement>(`[data-row="${row}"][data-col="${column}"]`)!;
const labels = (editor: Editor) => [[0, 0], [0, 1], [1, 0], [1, 1]].map(([r, c]) => cell(editor, r!, c!).getAttribute("data-cite-label"));
const copied = (editor: Editor) => {
  editor.commands.setNodeSelection(tableIn(editor).pos);
  return editor.view.serializeForClipboard(editor.state.selection.content()).dom.innerHTML;
};
const pasteAtEnd = (editor: Editor, html: string) => {
  editor.commands.setTextSelection(editor.state.doc.content.size - 1);
  editor.view.pasteHTML(html, new Event("paste") as ClipboardEvent);
};

describe("the citation of a table cell on the sheet", () => {
  it("is drawn after the text of its cell, in reading order with the others, and never gets into the cell's text", () => {
    const editor = sheet();
    expect(citationLabels(editor.state.doc, STYLE).map((l) => l.cell ?? null)).toEqual([null, { row: 0, column: 1 }, { row: 1, column: 1 }, null]);
    const drawn = labels(editor);
    expect(drawn[0]).toBeNull();
    expect(drawn[1]).toMatch(/^\(.*Alfa.*2019.*\)$/);
    expect(drawn[3]).toMatch(/^\(.*Beta.*2019.*4.*\)$/);
    expect(cell(editor, 1, 1).textContent).toBe("12");
    expect(tiptapToCanonicalV5(editor.getJSON()).ok).toBe(true);
  });
  it("gives the whole source where notes are used, and leaves the numbers of the notes as they are", () => {
    const editor = sheet(undefined, undefined, true);
    const all = citationLabels(editor.state.doc, footnoteStyle(), true);
    expect([all[0]!.text, all[3]!.text]).toEqual(["1", "2"]);
    expect(all[1]!.text).toContain("Ogledni naslov Alfa");
    expect(all[1]!.text).toMatch(/^\(.*\)$/);
  });
  it("marks a source that is not in the list", () => {
    const editor = sheet(undefined, [SOURCES[0]!]);
    expect(labels(editor)[3]).toBe(MISSING_SOURCE);
    expect(cell(editor, 1, 1).hasAttribute("data-cite-missing")).toBe(true);
    expect(cell(editor, 0, 1).hasAttribute("data-cite-missing")).toBe(false);
  });
  it("comes and goes without drawing the table again, so the cursor stays in the cell", () => {
    const editor = sheet([table({ cellCitations: null })]);
    const place = cell(editor, 1, 1);
    place.focus();
    const write = (cellCitations: unknown) => editor.view.dispatch(editor.state.tr.setNodeMarkup(0, null, { ...tableIn(editor).attrs, cellCitations }));
    write(CITED);
    expect(cell(editor, 1, 1)).toBe(place);
    expect(document.activeElement).toBe(place);
    expect(labels(editor).filter(Boolean)).toHaveLength(2);
    write(null);
    expect(labels(editor)).toEqual([null, null, null, null]);
  });
  it("is reached in its cell", () => {
    const editor = sheet();
    Element.prototype.scrollIntoView ??= () => {};
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
    showCitation(editor, tableIn(editor).pos, { row: 1, column: 1 });
    expect(document.activeElement).toBe(cell(editor, 1, 1));
    expect(scroll).toHaveBeenCalled();
    scroll.mockRestore();
  });
});

describe("the work's sources count it", () => {
  it("in the counts, the plan, the recent sources, the places and the text of the work", () => {
    const chapter: JSONContent = { type: "heading", attrs: { nodeId: id(5), level: 2 }, content: [{ type: "text", text: "Uvod" }] };
    const editor = sheet([chapter, table()]);
    const { doc } = editor.state;
    expect([citationCount(doc, ALFA), citationCount(doc, GAMA)]).toEqual([1, 0]);
    expect([...citedSourcesIn(doc, 0, doc.content.size)]).toEqual([ALFA, BETA]);
    expect(uncitedSources(doc)).toEqual({ total: 3, uncited: 1 });
    expect(citePlaces(doc.toJSON()).map(({ sourceId, sentence, page }) => [sourceId, sentence, page])).toEqual([[ALFA, "Mjera Iznos (…)", null], [BETA, "Red 12 (…)", "4"]]);
    expect(workText(doc)).toMatch(/Red\t12 \S*Beta|Red\t12 \(.*Beta/);
    expect(sourceIdsOn(doc.child(1))).toEqual([ALFA, BETA]);
    expect([...planChapters(doc.toJSON())[0]!.cited]).toEqual([ALFA, BETA]);
    expect(citedBefore(doc, doc.content.size).sort()).toEqual([ALFA, BETA]);
  });
  it("turns into words when its source is removed, and moves with a source joined to another", () => {
    const editor = sheet();
    const joined = editor.state.apply(mergeSourcesTransaction(editor.state, GAMA, BETA)!);
    expect(joined.doc.child(1).attrs.cellCitations).toEqual([CITED[0], { ...CITED[1], sourceId: GAMA }]);
    const removed = editor.state.apply(removeSourceTransaction(editor.state, BETA)!);
    expect(removed.doc.child(1).attrs.cellCitations).toEqual([CITED[0]]);
    expect((removed.doc.child(1).attrs.rows as string[][])[1]![1]).toMatch(/^12 \S/);
    expect(citationCount(removed.doc, BETA)).toBe(0);
  });
  it("keeps the source when a cell has no room for the words", () => {
    const editor = sheet([table({ rows: [["a", "b"], ["c", "x".repeat(1000)]] })]);
    expect(removeSourceTransaction(editor.state, BETA)).toBeNull();
  });
});

describe("a copied table", () => {
  it("shows the citations to other programs and carries them for this editor", () => {
    const box = document.createElement("div");
    box.innerHTML = copied(sheet());
    expect([...box.querySelectorAll("td,th")].map((c) => c.textContent)[3]).toMatch(/^12 \(.*Beta.*\)$/);
    const own = box.querySelector(`[${CELL_CITATIONS}]`)!;
    expect(JSON.parse(own.getAttribute("data-fields")!).rows[1][1]).toBe("12");
  });
  it("keeps a source the other work lists and writes out one it does not", () => {
    const html = copied(sheet());
    const target = sheet([paragraph(7, "Drugi rad")], [SOURCES[0]!]);
    pasteAtEnd(target, html);
    const { attrs } = tableIn(target);
    expect(attrs.cellCitations).toEqual([CITED[0]]);
    expect((attrs.rows as string[][])[0]![1]).toBe("Iznos");
    expect((attrs.rows as string[][])[1]![1]).toMatch(/^12 \(.*Beta.*\)$/);
    expect(target.state.doc.attrs.sources).toEqual([SOURCES[0]]);
    expect(tiptapToCanonicalV5(target.getJSON()).ok).toBe(true);
  });
  it("leaves out citations that do not fit the table, and names an unlisted source without a text", () => {
    const html = copied(sheet());
    const box = document.createElement("div");
    const withCited = (value: string) => { box.innerHTML = html; box.querySelector(`[${CELL_CITATIONS}]`)!.setAttribute(CELL_CITATIONS, value); return box.innerHTML; };
    for (const bad of ["{", "[null]", JSON.stringify([{ row: 9, column: 0, sourceId: ALFA }]), JSON.stringify([{ row: 0, column: 0, sourceId: "x" }])]) {
      const target = sheet([paragraph(7, "Drugi rad")]);
      pasteAtEnd(target, withCited(bad));
      expect(tableIn(target).attrs.cellCitations).toBeNull();
      expect(tableIn(target).attrs.rows).toEqual([["Mjera", "Iznos"], ["Red", "12"]]);
    }
    const target = sheet([paragraph(7, "Drugi rad")], []);
    pasteAtEnd(target, withCited(JSON.stringify([{ row: 1, column: 1, sourceId: BETA }])));
    expect((tableIn(target).attrs.rows as string[][])[1]![1]).toBe(`12 ${UNLISTED_CITATION}`);
  });
});
