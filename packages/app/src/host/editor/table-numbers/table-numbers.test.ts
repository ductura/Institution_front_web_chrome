import { getSchema } from "@tiptap/core";
import { EditorState } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";
import { createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { NODE_ID_ATTRIBUTE } from "../../../../../editor-core/src/editor/interop";
import { findNow } from "../own-sources/work-text";
import { numbersOutsideMentionedTables } from "./table-numbers";

const schema = getSchema(createEditorExtensionsV5());
const ID = "00000000-0000-4000-8000-00000000000a";
const text = (t: string) => ({ type: "text", text: t });
const p = (...content: (string | object)[]) => ({ type: "paragraph", content: content.map((c) => (typeof c === "string" ? text(c) : c)) });
const h = (t: string) => ({ type: "heading", attrs: { level: 1 }, content: [text(t)] });
const table = (rows: string[][], attrs = {}) => ({ type: "table", attrs: { rows, header: true, title: "Ogledna tablica", stripes: false, landscape: false, ...attrs } });
const ANSWERS = table([["Odgovor", "Udio (%)"], ["Da", "62,5"], ["Ne", "37,5"]], { [NODE_ID_ATTRIBUTE]: ID });
const TOWNS = table([["Mjesto", "Broj"], ["Prvo", "40"], ["Drugo", "35"]], { [NODE_ID_ATTRIBUTE]: ID.replace(/a$/, "b") });
const docOf = (...content: object[]) => schema.nodeFromJSON({ type: "doc", attrs: { sources: [] }, content });
const found = (...content: object[]) => numbersOutsideMentionedTables(docOf(...content)).found.map((f) => f.number);

describe("numbers of a sentence against the table it mentions", () => {
  it("names the number the table does not have", () => {
    expect(found(p("U tablici 1 vidi se da je 65,2 % odgovorilo potvrdno, a 37,5 % niječno."), ANSWERS)).toEqual(["65,2 %"]);
  });

  it("a shifted decimal point is named, not confirmed", () => {
    const masses = table([["Uzorak", "Masa"], ["A", "3,2"], ["B", "3,9"]], { title: "Masa uzoraka u kg", [NODE_ID_ATTRIBUTE]: ID });
    expect(found(p("Tablica 1 pokazuje da uzorak B ima 390 kg."), masses)).toEqual(["390 kg"]);
    expect(numbersOutsideMentionedTables(docOf(p("Tablica 1 pokazuje da uzorak B ima 3900 g."), masses))).toEqual({ mentions: 1, checked: 1, found: [] });
  });

  it("reads each sentence alone and only the ones that mention a table", () => {
    expect(found(p("Udio je 12 %. Tablica 1 pokazuje da je 63 % za. Protiv je 80 %."), ANSWERS)).toEqual([]);
  });

  it("compares with the table that is mentioned, and with all of them when there are more", () => {
    expect(found(p("Prema tablici 2 udio je 62,5 %."), ANSWERS, TOWNS)).toEqual(["62,5 %"]);
    expect(found(p("Prema tablicama 1 i 2 udio je 62,5 %."), ANSWERS, TOWNS)).toEqual([]);
    expect(found(p("Prema tablicama 1 i 2 udio je 91 %."), ANSWERS, TOWNS)).toEqual(["91 %"]);
  });

  it("follows an inserted reference as well as a typed one", () => {
    const reference = { type: "crossReference", attrs: { targetId: ID } };
    const doc = docOf(p("Kako pokazuje ", reference, ", udio je 91 %."), ANSWERS);
    expect(numbersOutsideMentionedTables(doc).found.map((f) => [f.number, f.sentence]))
      .toEqual([["91 %", "Kako pokazuje Tablica 1, udio je 91 %."]]);
  });

  it("stays silent when the number may come from a source, a note, a picture or another part of the work", () => {
    const citation = { type: "citation", attrs: { sourceId: ID } };
    const note = { type: "footnote", attrs: { text: "Ogledna bilješka." } };
    expect(found(p("Tablica 1 i nalaz od 91 % ", citation, " razlikuju se."), ANSWERS)).toEqual([]);
    expect(found(p("Tablica 1 razlikuje se od 91 % (Ogledni, 2020)."), ANSWERS)).toEqual([]);
    expect(found(p("Tablica 1 razlikuje se od 91 %", note, "."), ANSWERS)).toEqual([]);
    expect(found(p("Tablica 1 i slika 3 pokazuju 91 %."), ANSWERS)).toEqual([]);
    expect(found(p("Tablica 1 i tablica 7 pokazuju 91 %."), ANSWERS)).toEqual([]);
    expect(found(p("U anketi je bilo 120 ispitanika."), p("Tablica 1 sažima odgovore 120 ispitanika."), ANSWERS)).toEqual([]);
    expect(found(p("Tablica 1 sažima odgovore 120 ispitanika."), ANSWERS)).toHaveLength(1);
  });

  it("does not read the number of the table, a typed caption or the list of references", () => {
    expect(found(p("Tablica 1. Udio od 91 % ispitanika"), ANSWERS)).toEqual([]);
    expect(found(ANSWERS, h("Literatura"), p("Ogledni autor, tablica 1, 91 %."))).toEqual([]);
  });

  it("keeps to the chosen chapter, tells how much was compared, and says nothing without a mention", () => {
    const doc = docOf(h("Prvo"), p("Tablica 1 pokazuje 91 %."), h("Drugo"), p("Tablica 1 pokazuje 92 %."), ANSWERS);
    let second = 0;
    doc.forEach((node, pos) => { if (node.textContent === "Drugo") second = pos; });
    expect(numbersOutsideMentionedTables(doc, 0, second).found.map((f) => f.number)).toEqual(["91 %"]);
    expect(numbersOutsideMentionedTables(doc, second).found.map((f) => f.number)).toEqual(["92 %"]);
    expect(numbersOutsideMentionedTables(docOf(p("Tablica 1 pokazuje 62,5 %."), ANSWERS))).toEqual({ mentions: 1, checked: 1, found: [] });
    expect(numbersOutsideMentionedTables(docOf(p("Udio je 91 %."), ANSWERS)).mentions).toBe(0);
    expect(numbersOutsideMentionedTables(docOf(p("Tablica 1 pokazuje 91 %."))).mentions).toBe(0);
  });

  it("gives a place that is still found after an edit above, and none after the number is changed", () => {
    const doc = docOf(p("Uvod."), p("Najprije rečenica. Tablica 1 pokazuje 91 %."), ANSWERS);
    const [f] = numbersOutsideMentionedTables(doc).found;
    const at = findNow(doc, f!.pos, f!.offset, f!.number)!;
    expect(doc.textBetween(at.from, at.to)).toBe("91 %");
    const state = EditorState.create({ doc });
    const moved = state.apply(state.tr.insertText("Dulji ", 1)).doc;
    const later = findNow(moved, f!.pos, f!.offset, f!.number)!;
    expect(moved.textBetween(later.from, later.to)).toBe("91 %");
    const edited = state.apply(state.tr.insertText("62,5 %", at.from, at.to)).doc;
    expect(findNow(edited, f!.pos, f!.offset, f!.number)).toBeNull();
  });
});
