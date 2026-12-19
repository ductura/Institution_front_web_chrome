import { describe, expect, it } from "vitest";

import { checkReferences } from "./references";
import type { CoreBlock, CoreDoc } from "./types";

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const GONE = "00000000-0000-4000-8000-00000000000c";
const h = (text: string): Omit<CoreBlock, "index"> => ({ kind: "heading", text, level: 1 });
const p = (text: string): Omit<CoreBlock, "index"> => ({ kind: "paragraph", text });
const doc = (blocks: Omit<CoreBlock, "index">[], more: Omit<CoreDoc, "blocks"> = {}): CoreDoc => ({ blocks: blocks.map((b, index) => ({ ...b, index })), ...more });
const ids = (f: readonly { id: string }[]) => f.map((x) => x.id);

describe("citations against the list of sources", () => {
  it("is a note when the work has neither citations nor sources", () => {
    expect(checkReferences(doc([p("Tekst.")])).map((f) => [f.id, f.status])).toEqual([["references-none", "info"]]);
  });
  it("is in order when every citation points at a listed source and every source is cited", () => {
    const f = checkReferences(doc([p("Tekst.")], { sources: [{ id: A, label: "Ogledni (2020)" }], citations: [{ block: 0, sourceId: A }, { block: 0, sourceId: A }] }));
    expect(f).toEqual([{ area: "references", id: "references-ok", status: "ok", values: { cited: 2, sources: 1 } }]);
  });
  it("names a citation whose source is no longer in the list once per source, at its first place, with the count", () => {
    const f = checkReferences(doc([p("a"), p("b")], { sources: [{ id: A, label: "Ogledni (2020)" }], citations: [{ block: 0, sourceId: A }, { block: 1, sourceId: GONE }, { block: 0, sourceId: GONE }] }));
    expect(f).toEqual([{ area: "references", id: "cite-unknown", status: "deviation", values: { n: 2 }, block: 1 }]);
  });
  it("notes a listed source that the text never cites, without counting it as a deviation", () => {
    const f = checkReferences(doc([p("a")], { sources: [{ id: A, label: "Ogledni (2020)" }, { id: B, label: "Drugi (2019)" }], citations: [{ block: 0, sourceId: A }] }));
    expect(f).toEqual([{ area: "references", id: "source-uncited", status: "info", values: { label: "Drugi (2019)" } }]);
  });
});

describe("typed citations against a typed list of sources, read by Lekta", () => {
  const listed = [p("Kako piše Ogledni (2020), tako je, a dodaje i (Nepoznati, 2018)."), h("Literatura"), p("Ogledni, A. (2020). Ogledni naslov. Zagreb: Primjer."), p("Drugi, B. (2019). Drugi naslov. Zagreb: Primjer.")];
  it("carries over a citation with no entry and an entry with no citation, at their blocks", () => {
    const f = checkReferences(doc(listed));
    expect(f.map((x) => [x.id, x.status, x.block])).toEqual([["cite-unlisted", "deviation", 0], ["entry-uncited", "info", 3]]);
    expect(f[0]?.values.text).toContain("Nepoznati");
    expect(String(f[1]?.values.text)).toContain("Drugi");
  });
  it("is in order when every typed citation has an entry and every entry is cited", () => {
    expect(ids(checkReferences(doc([p("Kako piše Ogledni (2020), tako je."), h("Literatura"), p("Ogledni, A. (2020). Ogledni naslov. Zagreb: Primjer.")])))).toEqual(["references-typed-ok"]);
  });
  it("checks nothing typed without a typed list of sources", () => {
    expect(ids(checkReferences(doc([p("Kako piše (Ogledni, 2020a), tako je.")])))).toEqual(["references-none"]);
  });
});
