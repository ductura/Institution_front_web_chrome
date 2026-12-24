import { describe, expect, it } from "vitest";

import type { LiveTextDocument } from "@/components/teacher/comment-place";
import { textOf, workText } from "./work-text";

const run = (text: string) => [{ type: "text", text, marks: [] }];
const work = (nodes: unknown[], schemaVersion = 5) => ({ schemaVersion, nodes, sources: [] }) as unknown as LiveTextDocument;

describe("a submitted work's text for the reader", () => {
  it("numbers chapters by the highest heading and keeps a number the author typed", () => {
    const { chapters } = workText(work([
      { type: "paragraph", id: "p0", children: run("Prije uvoda.") },
      { type: "heading", id: "h1", level: 2, children: run("Uvod") },
      { type: "paragraph", id: "p1", children: run("Prvi.") },
      { type: "heading", id: "h2", level: 2, children: run("2. Metoda") },
      { type: "heading", id: "h3", level: 3, children: run("Uzorak") },
      { type: "paragraph", id: "p2", children: run("  ") },
    ]));
    expect(chapters).toEqual([
      { title: "", blocks: ["p0"] },
      { id: "h1", title: "1. Uvod", blocks: ["p1"] },
      { id: "h2", title: "2. Metoda", blocks: ["h3"] },
    ]);
  });

  it("counts numbered items by level and starts again after other text", () => {
    const item = (id: string, level = 0) => ({ type: "orderedItem", id, level, children: run(id) });
    const { look } = workText(work([
      item("a"), item("b", 1), item("c", 1), item("d"), { type: "paragraph", id: "p", children: run("Tekst.") }, item("e"),
    ]));
    expect(["a", "b", "c", "d", "e"].map((id) => look.get(id)?.marker)).toEqual(["1.", "1.", "2.", "2.", "1."]);
  });

  it("keeps a table, a figure and the paragraphs of a box in their place", () => {
    const { chapters, look, text } = workText(work([
      { type: "heading", id: "h", level: 1, children: run("Nalazi") },
      { type: "box", id: "box", kind: "theorem", children: [{ type: "paragraph", id: "in", children: run("Tvrdnja.") }] },
      { type: "pageBreak", id: "br" },
      { type: "table", id: "t", rows: [["a"]], header: false, stripes: false, landscape: false },
    ]));
    expect(chapters[0]?.blocks).toEqual(["in", "t"]);
    expect(look.get("t")).toEqual({ tag: "div", whole: true });
    expect(text.has("t")).toBe(false);
  });

  it("leaves a citation out of the text, as every comment anchor does", () => {
    const cited = work([{ type: "paragraph", id: "p", children: [...run("Tvrdnja "), { type: "citation", sourceId: "s" }, ...run(".")] }], 4);
    expect(textOf(cited).get("p")).toBe("Tvrdnja .");
  });
});
