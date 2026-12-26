import { describe, expect, it, vi } from "vitest";
import type { DocumentNodeV3 } from "@/domain/document";
import type { Histories } from "../video";
import { candidates, confirmed } from "./RemovedParagraphs";

const paragraph = (id: string, text = "Odlomak"): DocumentNodeV3 =>
  ({ id: id as DocumentNodeV3["id"], type: "paragraph", children: [{ type: "text", text, marks: [] }] });
const item = { id: "p", index: 4, text: "Odlomak" };

describe("removed paragraphs", () => {
  it("uses only actual removals in the chosen session, skipping gaps and edits", () => {
    const change = { entry: "change", before: item.text, after: null };
    const histories = new Map([["p", [
      { ...change, index: 2 }, { entry: "gap", beforeIndex: 3 }, { ...change, index: 3, after: "" },
      { ...change, index: 4 }, { ...change, index: 5, before: null }, { ...change, index: 6 },
    ]]]) as unknown as Histories;
    expect(candidates(histories, 3, 5)).toEqual([item]);
  });

  it("reads the two sides of the actual step once, including identical paragraphs with separate identities", () => {
    const both = [item, { ...item, id: "q" }];
    const before = vi.fn(() => [paragraph("p"), paragraph("q")]);
    const after = vi.fn(() => [paragraph("other")]);
    expect(confirmed(both, before, after)).toEqual(both);
    for (const read of [before, after]) expect(read).toHaveBeenCalledExactlyOnceWith(4);
  });

  it("omits unverified states, moves, headings and mismatched text", () => {
    const p = paragraph("p");
    expect(confirmed([item], () => null, () => [])).toEqual([]);
    expect(confirmed([item], () => [p], () => null)).toEqual([]);
    expect(confirmed([item], () => [p], () => [p])).toEqual([]);
    expect(confirmed([item], () => [paragraph("p", "Drugo")], () => [])).toEqual([]);
    expect(confirmed([item], () => [{ ...p, type: "heading", level: 1 } as DocumentNodeV3], () => [])).toEqual([]);
  });
});
