import { expect, it } from "vitest";
import { nodeText } from "@/components/replay/replay-view";
import type { DocumentNodeV3 } from "@/domain/document";
import { comparePages, comparisonBeat, difference } from "./comparison";

it("keeps unchanged words between two distant edits neutral", () => {
  const before = "Prvo isto zadnje.";
  const after = "Novo isto drugo.";
  const { removed, added } = difference(before, after);
  expect(removed.map(r => before.slice(r.from, r.to))).toEqual(["Prvo", "zadnje"]);
  expect(added.map(r => after.slice(r.from, r.to))).toEqual(["Novo", "drugo"]);
});

it("uses DOM offsets after supplementary characters and repeated text", () => {
  expect(difference("🌱 vrt vrt", "🌱 vrt vrtovi").added).toEqual([{ from: 10, to: 13, kind: "added" }]);
  expect(difference("Isto", "Isto")).toEqual({ removed: [], added: [] });
  expect(difference("Vrt", "").removed).toEqual([{ from: 0, to: 3, kind: "removed" }]);
});

it("slows individual changes and gives a bounded extra pause to words and long edits", () => {
  expect(comparisonBeat(1)).toBeGreaterThan(120);
  expect(comparisonBeat(5)).toBeGreaterThan(comparisonBeat(1));
  expect(comparisonBeat(50000)).toBe(1600);
});

const paragraph = (id: string, text: string) => ({ id, type: "paragraph", children: [{ type: "text", text, marks: [] }] }) as unknown as DocumentNodeV3;
const first = "Prva rečenica odlomka govori o uzorku.";
const second = "Druga rečenica odlomka govori o postupku.";
/** The added and removed text of each block, by id. */
const changes = (before: DocumentNodeV3[], after: DocumentNodeV3[]) => {
  const { left, right } = comparePages(before, after);
  const cut = (nodes: DocumentNodeV3[], ranges: typeof left) => Object.fromEntries([...ranges].map(([id, list]) =>
    [id, list.map(({ from, to }) => nodeText(nodes.find(node => node.id === id)!).slice(from, to))]));
  return { removed: cut(before, left), added: cut(after, right) };
};

it("counts no text when a paragraph is split, whichever part keeps the id", () => {
  const whole = [paragraph("a", first + second), paragraph("z", "Kraj")];
  expect(changes(whole, [paragraph("a", first), paragraph("b", second), paragraph("z", "Kraj")])).toEqual({ removed: {}, added: {} });
  expect(changes(whole, [paragraph("b", first), paragraph("a", second), paragraph("z", "Kraj")])).toEqual({ removed: {}, added: {} });
});

it("counts no text when two paragraphs are joined, whichever id remains", () => {
  const two = [paragraph("a", first), paragraph("b", second), paragraph("z", "Kraj")];
  expect(changes(two, [paragraph("a", first + second), paragraph("z", "Kraj")])).toEqual({ removed: {}, added: {} });
  expect(changes(two, [paragraph("b", first + second), paragraph("z", "Kraj")])).toEqual({ removed: {}, added: {} });
});

it("counts only what was written around a split", () => {
  expect(changes([paragraph("a", first + second)], [paragraph("a", first + " Dopuna."), paragraph("b", second)]))
    .toEqual({ removed: {}, added: { a: [" Dopuna."] } });
});

it("keeps a new or replaced paragraph whole, also when it shares common words", () => {
  const added = "Uzorak je govor o postupku.";
  expect(changes([paragraph("a", first), paragraph("z", "Kraj")], [paragraph("a", first), paragraph("n", added), paragraph("z", "Kraj")]))
    .toEqual({ removed: {}, added: { n: [added] } });
  expect(changes([paragraph("a", first), paragraph("z", "Kraj")], [paragraph("n", added), paragraph("z", "Kraj")]))
    .toEqual({ removed: { a: [first] }, added: { n: [added] } });
});
