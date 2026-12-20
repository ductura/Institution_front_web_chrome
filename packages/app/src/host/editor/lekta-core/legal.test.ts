import { describe, expect, it } from "vitest";

import { checkLegal, typedSourceEntries } from "./legal";
import type { CoreBlock, CoreDoc } from "./types";

const h = (text: string, level = 1): Omit<CoreBlock, "index"> => ({ kind: "heading", text, level });
const p = (text: string): Omit<CoreBlock, "index"> => ({ kind: "paragraph", text });
const doc = (blocks: Omit<CoreBlock, "index">[], notes: string[] = []): CoreDoc => ({
  blocks: blocks.map((b, index) => ({ ...b, index })),
  footnotes: notes.map((text, i) => ({ id: i + 1, text })),
});
const ids = (f: readonly { id: string }[]) => f.map((x) => x.id);

describe("typed list of sources", () => {
  it("reads the paragraphs under the Literatura heading up to the next heading of the same level", () => {
    const d = doc([p("Uvod."), h("Literatura"), p("Ogledni, A., Naslov, 2020."), h("Podnaslov", 2), p("Unutra."), h("Prilozi"), p("Izvan.")]);
    expect(typedSourceEntries(d).map((e) => e.p)).toEqual([2, 4]);
  });
  it("is empty without such a heading", () => {
    expect(typedSourceEntries(doc([p("Tekst.")]))).toEqual([]);
  });
});

describe("legal footnotes read by Lekta", () => {
  it("says nothing for a work without footnotes", () => {
    expect(checkLegal(doc([p("Tekst.")]))).toEqual([]);
  });
  it("names an Ibid. with no preceding source and the gazette written as NN", () => {
    const f = checkLegal(doc([p("Tekst.")], ["Ibid., str. 5.", "Zakon o obveznim odnosima, NN, br. 35/05."]));
    expect(ids(f)).toContain("legal-ibid");
    expect(ids(f)).toContain("legal-gazette");
    expect(f.find((x) => x.id === "legal-ibid")?.values).toMatchObject({ note: 1 });
    expect(f.find((x) => x.id === "legal-ibid")?.status).toBe("deviation");
  });
  it("names an op. cit. that points at a later note", () => {
    const f = checkLegal(doc([p("Tekst.")], ["Ogledni, op. cit. u bilj. 2, str. 3.", "Ogledni, A., Ogledni naslov, Zagreb 2020, str. 3."]));
    expect(ids(f)).toContain("legal-opcit");
  });
  it("is in order for a full first citation followed by Ibid.", () => {
    const f = checkLegal(doc([p("Tekst.")], ["Ogledni, A., Ogledni naslov, Zagreb 2020, str. 3.", "Ibid., str. 4."]));
    expect(f.filter((x) => x.status === "deviation")).toEqual([]);
  });
  it("lists a bibliography entry that no footnote cites in full, at its block", () => {
    const f = checkLegal(doc([p("Tekst."), h("Literatura"), p("Drugi, B., Drugi naslov, Zagreb 2019.")], ["Ogledni, A., Ogledni naslov, Zagreb 2020, str. 3."]));
    const x = f.find((y) => y.id === "legal-bibliography-uncited");
    expect(x?.block).toBe(2);
    expect(ids(f)).toContain("legal-bibliography-missing");
  });
});
