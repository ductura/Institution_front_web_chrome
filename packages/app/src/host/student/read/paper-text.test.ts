import { describe, expect, it } from "vitest";

import { excerpt, paperBlocks, wordsOf } from "./paper-text";

const text = (...parts: string[]) => parts.map((part) => ({ type: "text", text: part }));

describe("the text of a small sheet", () => {
  it("reads a saved work and a skica alike, nested lists too, without tables, pictures and empty lines", () => {
    const saved = { schemaVersion: 1, nodes: [
      { type: "heading", children: text("Uvod") }, { type: "paragraph", children: text("Prvi ", "odlomak.") }, { type: "paragraph", children: [] },
      { type: "table", children: [{ type: "tableRow", children: [{ type: "tableCell", children: [{ type: "paragraph", children: text("U tablici") }] }] }] },
      { type: "image", src: "x" }, { type: "bulletItem", children: text("Stavka") },
    ] };
    expect(paperBlocks(JSON.stringify(saved))).toEqual([{ kind: "h", text: "Uvod" }, { kind: "p", text: "Prvi odlomak." }, { kind: "p", text: "Stavka" }]);
    const draft = { type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: text("U popisu") }] }] }] };
    expect(paperBlocks(JSON.stringify(draft))).toEqual([{ kind: "p", text: "U popisu" }]);
  });
  it("shows nothing of what is not a document", () => {
    for (const value of [null, "", "{nije json", "[1, 2]", "3", '{"type":"doc"}', '{"nodes":[null,{"type":"paragraph","children":[null,{"text":5}]}]}']) expect(paperBlocks(value)).toEqual([]);
  });
  it("counts words", () => {
    expect(wordsOf([{ kind: "h", text: "Uvod u  temu" }, { kind: "p", text: "još\njedna" }])).toBe(5);
    expect(wordsOf([])).toBe(0);
  });
  it("takes about a sheet from the start or the end, in the order of the work", () => {
    const blocks = Array.from({ length: 30 }, (_, i) => ({ kind: "p" as const, text: `${i}:`.padEnd(100, "x") }));
    for (const from of ["start", "end"] as const) {
      const part = excerpt(blocks, from);
      expect(part).toHaveLength(11);
      expect(part[0]!.text.startsWith(from === "start" ? "0:" : "19:")).toBe(true);
    }
    const [long] = excerpt([{ kind: "p", text: "a".repeat(2000) + "kraj" }], "end");
    expect(long!.text).toHaveLength(1100);
    expect(long!.text.endsWith("kraj")).toBe(true);
  });
});
