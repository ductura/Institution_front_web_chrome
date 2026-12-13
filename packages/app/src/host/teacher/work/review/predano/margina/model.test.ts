import { describe, expect, it } from "vitest";

import { marginaMessages } from "./messages.hr";
import { commentsAt, pickOrder, pinOf, quoted, segmentsOf, studentVisible, validAnchor, type MarginBlock, type MarginComment, type MarginNote } from "./model";
import { forbiddenInReview } from "../../forbidden";

const blocks: readonly MarginBlock[] = [
  { id: "a", text: "Metoda je opisana. Uzorak je malen.", chapter: "Metodologija", position: 1, section: 0 },
  { id: "b", text: "Uzorak je malen i nije slučajan.", chapter: "Rasprava", position: 2, section: 1 },
];
const note = (over: Partial<MarginNote>): MarginNote => ({ id: "n1", block: "a", version: 2, start: 19, end: 34, quote: "Uzorak je malen", type: "question", text: "Zašto?", ...over });

describe("anchors", () => {
  it("anchors to the range, not to the first occurrence of the phrase", () => {
    const second = quoted(blocks, "b", 2, 0, 15);
    expect(second?.block).toBe("b");
    expect(validAnchor(second, blocks)).toBe(true);
    // the same phrase in paragraph a at 19..34 is another place
    const first = quoted(blocks, "a", 2, 19, 34);
    expect(first?.quote).toBe("Uzorak je malen");
    expect(first?.block).not.toBe(second?.block);
  });
  it("refuses empty, blank and out of range selections", () => {
    expect(quoted(blocks, "a", 2, 3, 3)).toBeNull();
    expect(quoted(blocks, "a", 2, 18, 19)).toBeNull();
    expect(quoted(blocks, "a", 2, 0, 999)).toBeNull();
    expect(quoted(blocks, "zz", 2, 0, 3)).toBeNull();
  });
  it("is invalid once the text under the range changed", () => {
    expect(validAnchor({ block: "a", version: 2, start: 0, end: 5, quote: "Drugo" }, blocks)).toBe(false);
  });
});

describe("marks", () => {
  it("splits the paragraph at note edges and draws the hit", () => {
    const n = note({ start: 19, end: 34 });
    const parts = segmentsOf(blocks[0]!.text, [n], blocks, { block: "a", version: 2, start: 0, end: 5, quote: "Metod" });
    expect(parts.map((p) => p.kind)).toEqual(["hit", "plain", "question", "plain"]);
    expect(parts.map((p) => p.text).join("")).toBe(blocks[0]!.text);
  });
  it("leaves a note whose quote no longer matches unmarked", () => {
    const parts = segmentsOf(blocks[0]!.text, [note({ quote: "nešto drugo" })], blocks, null);
    expect(parts).toHaveLength(1);
  });
});

describe("pin and pickers", () => {
  it("has three states", () => {
    expect(pinOf(0, 0)).toEqual({ kind: "empty", count: 0 });
    expect(pinOf(0, 2)).toEqual({ kind: "voice", count: 2 });
    expect(pinOf(1, 2)).toEqual({ kind: "note", count: 3 });
  });
  it("lists the open chapter first", () => {
    expect(pickOrder(blocks, 1).map((b) => b.id)).toEqual(["b", "a"]);
  });
  it("shows only open threads of this version on a valid place", () => {
    const base: MarginComment = { id: "c1", block: "a", version: 2, start: 19, end: 34, quote: "Uzorak je malen", resolved: false, body: "x" };
    expect(commentsAt([base, { ...base, id: "c2", resolved: true }, { ...base, id: "c3", version: 1 }], blocks, "a", 2).map((c) => c.id)).toEqual(["c1"]);
  });
});

describe("what the student may see", () => {
  it("never includes a private note, whatever it says", () => {
    const notes = [note({ id: "p", type: "personal", text: "samo za mene" }), note({ id: "q", type: "question" }), note({ id: "f", type: "feedback" })];
    expect(studentVisible(notes, 2, blocks).map((n) => n.id)).toEqual(["q", "f"]);
  });
});

describe("messages", () => {
  it("carry no forbidden term, no middle dot and no prototype claim", () => {
    const flat = JSON.stringify(marginaMessages);
    expect(flat).not.toContain("·");
    expect(flat.toLowerCase()).not.toContain("izmišljeno");
    expect(flat).not.toContain("na ovom uređaju");
    expect(flat).not.toContain("u ovom primjeru");
    const texts = Object.values(marginaMessages).flatMap((v) => (typeof v === "string" ? [v] : typeof v === "object" ? Object.values(v) : []));
    for (const text of texts) expect(forbiddenInReview(String(text))).toEqual([]);
  });
});
