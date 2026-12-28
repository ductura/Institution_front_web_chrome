// IDE-R4 and IDE-R2: citations one after another are joined or put in order, and the sources of a chapter are found.
// Every source is invented.
import { getSchema } from "@tiptap/core";
import { history, undo } from "@tiptap/pm/history";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { NO_OBSERVATION, sourceOfChange } from "@/editor";
import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { holeSourceGroups } from "../marks/hole-source";
import { chapterSourceIds } from "./chapter-sources";
import { citationLabelPlugin, citationLabels } from "./citation-labels";
import { citationRun, joinRun, orderRun, outOfOrder } from "./citation-run";

const schema = getSchema(createEditorExtensionsV3());
const [A, B, C, GONE] = ["a", "b", "c", "d"].map((x) => `${x.repeat(8)}-${x.repeat(4)}-4${x.repeat(3)}-8${x.repeat(3)}-${x.repeat(12)}`) as [string, string, string, string];
const book = (id: string, name: string, year: number) => ({ id, type: "book", authors: [{ kind: "organization", name }], year, title: `Ogledni naslov ${name}`, place: "Ogledni grad", publisher: "Ogledni nakladnik" });
const cite = (sourceId: string, locator: string | null = null) => ({ type: "citation", attrs: { sourceId, locator } });
const text = (value: string) => ({ type: "text", text: value });
let n = 0;
const nodeId = () => `00000000-0000-4000-8000-${String(n += 1).padStart(12, "0")}`;
const paragraph = (...content: object[]) => ({ type: "paragraph", attrs: { nodeId: nodeId() }, content });
const heading = (value: string, level = 1) => ({ type: "heading", attrs: { nodeId: nodeId(), level }, content: [text(value)] });
const docOf = (...content: object[]) => schema.nodeFromJSON({ type: "doc",
  attrs: { sources: [book(A, "Šuma", 1990), book(B, "Čempres", 2020), book(C, "Alfa", 2005)] }, content });
const style = citationStyleOf(DEFAULT_STYLE_ID)!;
const stateOf = (doc: ReturnType<typeof docOf>, footnote = false) =>
  EditorState.create({ doc, plugins: [citationLabelPlugin(() => style, () => footnote)] });
const order = (state: EditorState) => citationLabels(state.doc, style).map((l) => l.text.replace(/^(?:\(|; )/u, "").split(",")[0]);

describe("citations one after another", () => {
  // "Tekst " is 1..7; the citations are at 7, 9 and 10.
  const state = stateOf(docOf(paragraph(text("Tekst "), cite(A, "7"), text(" "), cite(B), cite(C), text(" dalje "), cite(A))));

  it("finds the run from any of its citations, and none for one that stands alone", () => {
    for (const at of [7, 9, 10]) expect(citationRun(state, at)).toMatchObject({ from: 7, to: 11, apart: true });
    expect(citationRun(state, 18)).toBeNull();
    expect(citationRun(state, 2)).toBeNull();
    expect(citationRun(stateOf(state.doc, true), 7)).toBeNull();
    expect(citationRun(stateOf(docOf(paragraph(cite(A), cite(GONE)))), 1)).toBeNull();
  });

  it("orders by the Croatian alphabet and by year, and keeps the page and the text around", () => {
    const run = citationRun(state, 7)!;
    const byName = state.apply(orderRun(state, run, "name"));
    expect(order(byName).slice(0, 3)).toEqual(["Alfa", "Čempres", "Šuma"]);
    expect(byName.doc.nodeAt(10)?.attrs).toMatchObject({ sourceId: A, locator: "7" });
    expect(byName.doc.textContent).toBe(state.doc.textContent);
    expect(outOfOrder(citationRun(byName, 7)!, "name")).toBe(false);
    expect(order(state.apply(orderRun(state, run, "year"))).slice(0, 3)).toEqual(["Šuma", "Alfa", "Čempres"]);
  });

  it("joins them into one bracket, as a change of the application", () => {
    const tr = joinRun(state, citationRun(state, 9)!);
    const joined = state.apply(tr);
    expect(citationRun(joined, 7)).toMatchObject({ from: 7, to: 10, apart: false });
    expect(citationLabels(joined.doc, style).slice(0, 3).map((l) => l.text).join("")).toMatch(/^\([^()]*; [^()]*; [^()]*\)$/u);
    expect(originOfChange([tr], sourceOfChange([tr], NO_OBSERVATION))).toBeNull();
    expect(schema.nodeFromJSON(joined.doc.toJSON()).eq(joined.doc)).toBe(true);
  });

  it("undoes one click at a time, however fast they follow", () => {
    const start = EditorState.create({ doc: state.doc, plugins: [citationLabelPlugin(() => style), history()] });
    const joined = start.apply(joinRun(start, citationRun(start, 7)!));
    let now = joined.apply(orderRun(joined, citationRun(joined, 7)!, "name"));
    expect(now.doc.eq(joined.doc)).toBe(false);
    undo(now, (tr) => { now = now.apply(tr); });
    expect(now.doc.eq(joined.doc)).toBe(true);
    undo(now, (tr) => { now = now.apply(tr); });
    expect(now.doc.eq(start.doc)).toBe(true);
  });
});

describe("the sources of a chapter", () => {
  const doc = docOf(
    heading("Prvo"), paragraph(text("Uvod "), cite(A)),
    heading("Drugo"), paragraph(text("Prije "), cite(B)), heading("Podnaslov s još nekoliko riječi", 2), paragraph(text("[izvor] ")), paragraph(text("Poslije "), cite(C), cite(B)));
  let hole = 0;
  doc.descendants((node, pos) => { if (node.text?.startsWith("[izvor]")) hole = pos; });

  it("takes the whole chapter with its parts, the nearest first, and nothing from another chapter", () => {
    expect(chapterSourceIds(doc, hole)).toEqual([C, B]);
    expect(chapterSourceIds(doc, 1)).toEqual([A]);
    expect(chapterSourceIds(docOf(paragraph(cite(A))), 1)).toEqual([]);
  });

  it("offers them in the hole before the ones cited last, each source once", () => {
    const groups = holeSourceGroups(doc, { kind: "hole", level: 1, name: "Za provjeru", from: hole, to: hole + 7 }, [B, A]);
    expect(groups.chapter.map((s) => s.id)).toEqual([C, B]);
    expect(groups.recent.map((s) => s.id)).toEqual([A]);
    expect(groups.rest).toEqual([]);
  });
});
