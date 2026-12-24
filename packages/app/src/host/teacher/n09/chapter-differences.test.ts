import { expect, it } from "vitest";
import type { DocumentNodeV3 } from "@/domain/document";
import { chapterDifferences, START } from "./chapter-differences";
import { comparePages } from "./comparison";

const block = (id: string, text: string, type: "paragraph" | "heading" = "paragraph", marks: string[] = []) =>
  ({ id, type, ...(type === "heading" ? { level: 1 } : {}), children: [{ type: "text", text, marks }] }) as unknown as DocumentNodeV3;
const compare = (before: DocumentNodeV3[], after: DocumentNodeV3[]) => chapterDifferences(before, after, comparePages(before, after));

it("counts added and removed characters in the chapter that holds them", () => {
  const before = [block("a", "Predgovor"), block("h1", "Uvod", "heading"), block("b", "Isto"), block("h2", "Kraj", "heading"), block("c", "Staro")];
  const after = [block("a", "Predgovor"), block("h1", "Uvod", "heading"), block("b", "Isto 🌱"), block("h2", "Kraj", "heading")];
  expect(compare(before, after).map(({ key, label, added, removed, changed }) => ({ key, label, added, removed, changed }))).toEqual([
    { key: START, label: null, added: 0, removed: 0, changed: false },
    { key: "h1", label: "Uvod", added: 2, removed: 0, changed: true },
    { key: "h2", label: "Kraj", added: 0, removed: 5, changed: true },
  ]);
});

it("keeps a removed chapter beside its old neighbour and takes a renamed heading from the later version", () => {
  const before = [block("h1", "Uvod", "heading"), block("x", "Metode", "heading"), block("h2", "Kraj", "heading")];
  const after = [block("h1", "Početak", "heading"), block("h2", "Kraj", "heading"), block("y", "Prilozi", "heading")];
  const rows = compare(before, after);
  expect(rows.map(r => r.label)).toEqual(["Početak", "Metode", "Kraj", "Prilozi"]);
  expect(rows.map(r => [r.before.length, r.after.length])).toEqual([[1, 1], [1, 0], [1, 1], [0, 1]]);
});

it("reports formatting and order as changes without added or removed text", () => {
  const h = block("h", "Uvod", "heading");
  const rows = (after: DocumentNodeV3[]) => compare([h, block("a", "Prvi"), block("b", "Drugi")], after)[0];
  expect(rows([h, block("a", "Prvi", "paragraph", ["bold"]), block("b", "Drugi")])).toMatchObject({ added: 0, removed: 0, changed: true });
  expect(rows([h, block("b", "Drugi"), block("a", "Prvi")])).toMatchObject({ added: 0, removed: 0, changed: true });
  expect(rows([h, block("a", "Prvi"), block("b", "Drugi")])).toMatchObject({ added: 0, removed: 0, changed: false });
});
