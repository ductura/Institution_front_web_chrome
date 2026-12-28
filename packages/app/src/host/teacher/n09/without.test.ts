// R-43: the text of one change is taken out of the picture of the work, whole and nothing else, and never out of the record.
import { expect, it } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { reportsOf } from "./narrowing";
import { lineageOf } from "./text-lineage";
import type { Histories } from "./video";
import { insertsIn, placesOf, withoutChange } from "./without";

const change = (index: number, before: string | null, after: string) =>
  ({ entry: "change", index, kind: "insert", source: "paste", before, after, removed: "", inserted: "" }) as ParagraphHistoryEntry;
const text = (value: string, marks: string[] = []) => ({ type: "text", text: value, marks });
const node = (id: string, ...children: unknown[]) => ({ type: "paragraph", id, children }) as unknown as DocumentNodeV3;

const INSERT = "Zalijepljena rečenica iz bilježaka.";
const histories: Histories = new Map([
  ["a", [change(1, null, "Moja misao."), change(2, "Moja misao.", `Moja ${INSERT} misao.`)]],
  ["b", [change(2, null, INSERT)]],
  ["c", [change(3, null, "Kraj.")]],
]);
const citation = { type: "citation", sourceId: "s1" };
const nodes = [node("a", text("Moja "), text("Zalijepljena rečenica", ["bold"]), citation, text(" iz bilježaka. misao.")), node("b", text(INSERT)), node("c", text("Kraj."))];

it("leaves out the text of the change through marks and atoms, and a paragraph it brought whole", () => {
  const lineage = lineageOf(histories, 3), before = JSON.stringify(nodes);
  const left = withoutChange(nodes, lineage, 2)!;
  expect(left.map((own) => own.id)).toEqual(["a", "c"]);
  expect(left[0]!.children).toEqual([text("Moja "), citation, text("misao.")]);
  expect(JSON.stringify(nodes)).toBe(before);
});

it("gives nothing for a change with no text in the work, or when the sheet and the record do not say the same", () => {
  const lineage = lineageOf(histories, 3);
  expect(withoutChange(nodes, lineage, 9)).toBeNull();
  expect(withoutChange([node("b", text(`${INSERT}!`))], lineage, 2)).toBeNull();
});

it("offers only insertions long enough to be one", () => {
  const lineage = lineageOf(histories, 3);
  expect(insertsIn(lineage, "a")).toEqual([{ change: 2, text: `${INSERT} ` }]);
  expect(insertsIn(lineage, "c")).toEqual([]);
  expect(insertsIn(lineage, "nema")).toEqual([]);
});

it("places marks in sheet order, including a removed paragraph moved before the first survivor", () => {
  const lineage = lineageOf(histories, 3);
  const moved = [nodes[1]!, nodes[2]!, nodes[0]!];
  const left = withoutChange(moved, lineage, 2)!;
  const marks = placesOf(left, lineage, 2, moved);
  expect(marks.get("c")).toEqual([{ from: 0, to: 0, kind: "removed" }]);
  expect(marks.get("a")).toEqual([{ from: 5, to: 5, kind: "removed" }]);
});

it("refuses partial removals when a block does not match or the trace is uncertain", () => {
  const lineage = lineageOf(histories, 3);
  const stale = [nodes[0]!, node("b", text("Drugo stanje."))];
  expect(withoutChange(stale, lineage, 2)).toBeNull();
  expect(insertsIn(lineage, "a", stale)).toEqual([]);
  expect(withoutChange(nodes, { ...lineage, missing: null }, 2)).toBeNull();
  expect(insertsIn({ ...lineage, missing: null }, "b")).toEqual([]);
  expect(withoutChange(nodes, lineage, 0)).toBeNull();
});

it("preserves footnote contents and citations even when all paragraph text goes", () => {
  const note = { type: "footnote", text: "Bilješka", content: [text("Bilješka"), citation] };
  const doc = [node("a", text(INSERT), note, citation)];
  const lineage = lineageOf(new Map([["a", [change(1, null, INSERT)]]]), 1);
  const left = withoutChange(doc, lineage, 1)!;
  expect(left[0]?.children).toEqual([note, citation]);
  expect(placesOf(left, lineage, 1, doc).get("a")).toEqual([{ from: 0, to: 0, kind: "removed", atomBoundary: 0 }]);
  const split = [node("a", note, text(INSERT.slice(0, 3)), text(INSERT.slice(3, 10), ["bold"]), citation, text(INSERT.slice(10)))];
  const rest = withoutChange(split, lineage, 1)!;
  expect(placesOf(rest, lineage, 1, split).get("a")?.map(m => m.atomBoundary)).toEqual([1, 2]);
});

it("keeps Unicode pairs intact and counts characters rather than UTF-16 units for eligibility", () => {
  const short = "😊".repeat(12);
  const lineage = lineageOf(new Map([["a", [change(1, null, short), change(2, short, short + INSERT)]]]), 2);
  expect(insertsIn(lineage, "a")).toEqual([{ change: 2, text: INSERT }]);
  const doc = [node("a", text(short + INSERT))];
  const left = withoutChange(doc, lineage, 2)!;
  expect(left[0]?.children).toEqual([text(short)]);
  expect(placesOf(left, lineage, 2, doc).get("a")?.[0]?.from).toBe(short.length);
});

it("never offers or removes a recovered paragraph as one insertion, but keeps the next event", () => {
  const recovered = "U vrtu raste stablo. Procvjetalo je.";
  const later = " Danas smo zalili voćke u vrtu.";
  const sheet = [node("a", text(recovered + later))];
  const lineage = lineageOf(new Map([["a", [change(7, null, recovered), change(8, recovered, recovered + later)]]]), 8);
  const reports = reportsOf([
    { index: 5, segment: 3, sequence: 5, stepsNotReceived: true },
    { index: 6, segment: 3, sequence: 5 },
    { index: 7, segment: 3, sequence: 5 },
    { index: 8, segment: 3, sequence: 6 },
  ]);
  expect(insertsIn(lineage, "a", sheet, reports)).toEqual([{ change: 8, text: later }]);
  expect(withoutChange(sheet, lineage, 7, reports)).toBeNull();
  expect(withoutChange(sheet, lineage, 8, reports)?.[0]?.children).toEqual([text(recovered)]);
  expect(sheet[0]?.children).toEqual([text(recovered + later)]);
});
