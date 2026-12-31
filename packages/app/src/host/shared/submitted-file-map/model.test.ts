import { describe, expect, it } from "vitest";

import type { TextBlock } from "../provenance/marked-text";
import { lettersOf, mapFile, passagesOn } from "./model";

// Invented text.
const A = "Prvi odlomak opisuje izmišljenu temu rada i daje njezin kratak pregled za čitatelja.";
const B = "Drugi odlomak prelazi s jednog lista na drugi, pa njegov početak i kraj ne stoje na istom listu dokumenta.";
const C = "Treći odlomak zaključuje izmišljeni rad jednom dovoljno dugom rečenicom.";
const block = (id: string, text: string, heading = false): TextBlock => ({ id, heading, text }) as TextBlock;
const pagesOf = (map: ReturnType<typeof mapFile>) => map.passages.map(({ id, from, to }) => [id, from, to]);

describe("R-94: paragraphs on the pages of the submitted PDF", () => {
  it("compares only letters and digits, so line breaks, hyphens and joined letters do not matter", () => {
    expect(lettersOf("Defi-\nnicija ﬁlma, 2. izd.")).toBe("definicijafilma2izd");
  });
  it("places each paragraph from its first to its last page and keeps the place in the document", () => {
    const map = mapFile([block("h", "Uvod", true), block("a", A), block("b", B), block("c", C)],
      ["Sadržaj Uvod 2", `Uvod ${A} ${B.slice(0, 50)}`, `2 ${B.slice(50)}`, C]);
    expect(pagesOf(map)).toEqual([["a", 2, 2], ["b", 2, 3], ["c", 4, 4]]);
    expect(map.passages.map((p) => p.place)).toEqual([2, 3, 4]);
    expect(map.unplaced).toBe(0);
    expect(passagesOn(map, 3).map((p) => p.id)).toEqual(["b"]);
    expect(passagesOn(map, 1)).toEqual([]);
  });
  it("finds a paragraph whose first words are broken by a printed citation", () => {
    const map = mapFile([block("a", A), block("c", C)], [`Prvi odlomak (Izmišljen, 2020) ${A.slice(13)}`, C]);
    expect(pagesOf(map)).toEqual([["a", 1, 1], ["c", 2, 2]]);
  });
  it("places the same paragraph written twice in the order of the document", () => {
    expect(pagesOf(mapFile([block("a", A), block("c", C), block("d", A)], [A, C, A]))).toEqual([["a", 1, 1], ["c", 2, 2], ["d", 3, 3]]);
  });
  it("places a short paragraph only when one match stands between its neighbours; otherwise it is counted", () => {
    const blocks = [block("a", A), block("s", "Kratko."), block("c", C)];
    expect(pagesOf(mapFile(blocks, [`kratko ${A}`, "Kratko.", `${C} kratko`]))).toEqual([["a", 1, 1], ["s", 2, 2], ["c", 3, 3]]);
    const twice = mapFile(blocks, [A, "Kratko. Kratko.", C]);
    expect([pagesOf(twice), twice.unplaced]).toEqual([[["a", 1, 1], ["c", 3, 3]], 1]);
  });
  it("counts what the PDF does not hold and leaves empty paragraphs out", () => {
    expect(mapFile([block("a", A), block("e", " "), block("c", C)], [C])).toMatchObject({ passages: [{ id: "c", from: 1 }], unplaced: 1 });
    expect(mapFile([block("a", A)], [""])).toEqual({ passages: [], unplaced: 1 });
    expect(mapFile([], ["x"])).toEqual({ passages: [], unplaced: 0 });
  });
});
