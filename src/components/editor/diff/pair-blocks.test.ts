import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { changedRows, pairBlocks, pairedRows } from "./pair-blocks";

const p = (text: string) => ({ kind: "paragraph", text });
const pairs = (removed: string[], added: string[], max?: number) => pairBlocks(removed.map(p), added.map(p), max);
const b = (change: "unchanged" | "removed" | "added", text: string, kind = "paragraph") => ({ kind, change, text });

describe("pairBlocks", () => {
  it("pairs by shared words, not by place", () => {
    expect(pairs(["Mreža ima tri razine.", "Birani su iz popisa."], ["Birani su iz javnog popisa."])).toEqual([[1, 0]]);
  });

  it("pairs each of two paragraphs reworded one after the other with its own new text", () => {
    expect(pairs(["Mreža ima tri razine.", "Birani su iz popisa."], ["Mreža ima četiri razine.", "Birani su iz javnog popisa."])).toEqual([[0, 0], [1, 1]]);
  });

  it("takes one removed and one added block of a kind for one block, whatever its words", () => {
    expect(pairs(["D"], ["E"])).toEqual([[0, 0]]);
    expect(pairBlocks([p("a b")], [{ kind: "quote", text: "a b c" }])).toEqual([]);
    expect(pairBlocks([{ kind: "heading", level: 1, text: "a" }], [{ kind: "heading", level: 2, text: "a" }])).toEqual([]);
  });

  it("among several blocks pairs from half of the words on, and nothing below it", () => {
    expect(pairs(["a b c d", "q"], ["a b x y"])).toEqual([[0, 0]]);
    expect(pairs(["a b c d e", "q"], ["a b x y z"])).toEqual([]);
  });

  it("does not count a repeated word more often than it stands in both", () => {
    expect(pairs(["a a a a", "q"], ["a b c d"])).toEqual([]);
  });

  it("ignores case and punctuation", () => {
    expect(pairs(["Šuma, i more!", "q"], ["šuma i more"])).toEqual([[0, 0]]);
  });

  it("takes the closer of two similar paragraphs", () => {
    expect(pairs(["a b c d"], ["a b x y", "a b c y"])).toEqual([[0, 1]]);
  });

  it("does not pair blocks that changed places both at once", () => {
    expect(pairs(["a b c", "d e f"], ["d e f", "a b c"])).toHaveLength(1);
  });

  it("pairs nothing beyond the limit, without text and in an empty run", () => {
    expect(pairs(["a", "b"], ["a", "b"], 3)).toEqual([]);
    expect(pairs([], ["a"])).toEqual([]);
    expect(pairs(["a"], [])).toEqual([]);
    expect(pairs(["…", "–"], ["…"])).toEqual([]);
  });
});

describe("pairedRows", () => {
  const change = fc.constantFrom("unchanged" as const, "removed" as const, "added" as const);
  const block = fc.record({ change, kind: fc.constantFrom("paragraph", "quote"), text: fc.array(fc.constantFrom("a", "b", "c", "d"), { maxLength: 4 }).map((w) => w.join(" ")) });

  it("keeps every block once and both versions in their order", async () => {
    await fc.assert(fc.property(fc.array(block, { maxLength: 14 }), (blocks) => {
      const rows = pairedRows(blocks);
      expect(rows.flatMap((r) => (r.before ? [r.before] : []))).toEqual(blocks.filter((x) => x.change !== "added"));
      expect(rows.flatMap((r) => (r.after ? [r.after] : []))).toEqual(blocks.filter((x) => x.change !== "removed"));
    }));
  });

  const ONE = "Mreža ima tri razine i sedam čvorova.", TWO = "Podatke smo skupljali dva tjedna u svibnju.";

  it("pairs a split paragraph with its longer part, the first of two equal ones, and shows the other as added", () => {
    expect(changedRows([b("removed", `${ONE} ${TWO}`), b("added", ONE), b("added", TWO)]))
      .toEqual([{ before: `${ONE} ${TWO}`, after: ONE }, { after: TWO }]);
    expect(changedRows([b("removed", `${ONE} ${TWO} Bilo ih je sto.`), b("added", ONE), b("added", `${TWO} Bilo ih je sto.`), b("unchanged", "Kraj.")]))
      .toEqual([{ after: ONE }, { before: `${ONE} ${TWO} Bilo ih je sto.`, after: `${TWO} Bilo ih je sto.` }]);
  });

  it("shows two paragraphs joined into one as one of them extended, and the other as removed", () => {
    expect(changedRows([b("removed", ONE), b("removed", TWO), b("added", `${ONE} ${TWO}`)]))
      .toEqual([{ before: ONE, after: `${ONE} ${TWO}` }, { before: TWO }]);
  });

  it("pairs a paragraph that stood twice only once", () => {
    const rows = changedRows([b("removed", ONE), b("removed", ONE), b("added", `Danas ${ONE}`)]);
    expect(rows).toHaveLength(2);
    expect(rows.filter((row) => row.before && row.after)).toEqual([{ before: ONE, after: `Danas ${ONE}` }]);
    expect(changedRows([b("removed", ONE), b("added", `Danas ${ONE}`), b("added", `Danas ${ONE}`)])).toHaveLength(2);
  });

  it("does not pair a removal with an addition that stood before it", () => {
    expect(changedRows([b("added", "C"), b("removed", "D")])).toEqual([{ after: "C" }, { before: "D" }]);
  });
});
