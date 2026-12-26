// R-43: the text of one change is taken out of the picture of the work, whole and nothing else, and never out of the record.
import { expect, it } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";
import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { lineageOf } from "./text-lineage";
import type { Histories } from "./video";
import { insertsIn, withoutChange } from "./without";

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
