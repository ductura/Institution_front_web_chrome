import { describe, expect, it } from "vitest";

import { checkReferences, isEmptyHref } from "./references";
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
  it("finds a citation typed as text in the body, but not in a typed list of sources", () => {
    const f = checkReferences(doc([p("Kako piše (Ogledni, 2020a), tako je."), h("Literatura"), p("(Ogledni, 2020) nešto")]));
    expect(f).toEqual([{ area: "references", id: "cite-plain", status: "deviation", values: { text: "(Ogledni, 2020a)" }, block: 0 }]);
  });
});

describe("links", () => {
  it("flags a link without an address and leaves a real one alone", () => {
    const f = checkReferences(doc([p("a")], { links: [{ block: 0, href: "https://primjer.invalid/a", text: "dobra" }, { block: 0, href: " ", text: "prazna" }, { block: 0, href: "https://", text: "samo shema" }] }));
    expect(f.map((x) => [x.id, x.values.text])).toEqual([["link-empty", "prazna"], ["link-empty", "samo shema"]]);
    expect(ids(checkReferences(doc([p("a")], { links: [{ block: 0, href: "mailto:ured@primjer.invalid", text: "pošta" }] })))).toEqual(["references-none"]);
  });
  it("reads an empty, bare-hash or scheme-only address as empty", () => {
    expect(["", "  ", "#", "https://", "http:", "mailto:"].map(isEmptyHref)).toEqual([true, true, true, true, true, true]);
    expect(["https://primjer.invalid", "#odjeljak", "/put", "mailto:a@primjer.invalid"].map(isEmptyHref)).toEqual([false, false, false, false]);
  });
});
