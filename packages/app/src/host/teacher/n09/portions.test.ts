import { expect, it } from "vitest";
import type { DocumentNodeV3 } from "@/domain/document";
import { chaptersOf } from "./portions";

const node = (id: string, level?: number, text = id) => ({
  id, type: level ? "heading" : "paragraph", level, children: [{ type: "text", text, marks: [] }],
}) as unknown as DocumentNodeV3;

it("keeps nested chapters inside their parents and distinguishes identical titles", () => {
  const chapters = chaptersOf([node("intro"), node("a", 1, "Naslov"), node("b", 2), node("p"),
    node("c", 2), node("d", 1, "Naslov"), node("end")]);
  expect(chapters.map(c => [c.value, ...c.ids])).toEqual([
    ["c:a", "a", "b", "p", "c"], ["c:b", "b", "p"], ["c:c", "c"], ["c:d", "d", "end"],
  ]);
});

it("does not invent a chapter for unstructured text or an empty heading", () => {
  expect(chaptersOf([node("a"), node("b", 1, " "), node("p")])).toEqual([]);
  expect([...chaptersOf([node("a", 1), node("b", 1, ""), node("p")])[0]!.ids]).toEqual(["a"]);
});
