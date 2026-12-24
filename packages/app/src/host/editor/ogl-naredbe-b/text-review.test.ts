import { describe, expect, it } from "vitest";

import { reviewDocOf } from "../../../../../../src/components/editor/review/model";
import { outlineRows, seamRows, sentences, termRows, TERMS_SHOWN } from "./text-review";

// Invented text only.
const doc = reviewDocOf([
  { kind: "heading", level: 1, text: "Uvod" },
  { kind: "paragraph", text: "Prva rečenica uvoda. Druga rečenica uvoda!", citations: 2 },
  { kind: "paragraph", text: "Treća rečenica uvoda. Zadnja rečenica uvoda." },
  { kind: "heading", level: 1, text: "Metoda" },
  { kind: "paragraph", text: "Metoda koristi RAZ i DVA. Metoda je opisana." },
  { kind: "quote", text: "Citat o metodi." },
  { kind: "paragraph", text: "   " },
]);

describe("sentences", () => {
  it("splits at full stops, question and exclamation marks as the sample does", () => {
    expect(sentences("Jedan. Dva? Tri!").map((s) => s.trim())).toEqual(["Jedan.", "Dva?", "Tri!"]);
    expect(sentences("Bez točke")).toEqual(["Bez točke"]);
  });
});

describe("outlineRows", () => {
  it("lists a row per paragraph and quote with text, with the chapter, words and citations", () => {
    const rows = outlineRows(doc, "all", -1, "Rad");
    expect(rows.map((r) => r.title)).toEqual(["Prva rečenica uvoda.", "Treća rečenica uvoda.", "Metoda koristi RAZ i DVA.", "Citat o metodi."]);
    expect(rows[0]).toMatchObject({ heading: "Uvod", words: 6, citations: 2 });
    expect(rows[2]!.heading).toBe("Metoda");
  });
  it("keeps to the chapter in the chapter scope", () => {
    expect(outlineRows(doc, "chapter", 1, "Rad").map((r) => r.heading)).toEqual(["Metoda", "Metoda"]);
  });
  it("leaves no space before the full stop where a citation stood", () => {
    const cited = reviewDocOf([{ kind: "paragraph", text: "Tvrdnja iz izvora \u{FFFC}. Druga \u{FFFC} tvrdnja." }]);
    expect(outlineRows(cited, "all", -1, "Bez naslova").map((r) => r.title)).toEqual(["Tvrdnja iz izvora."]);
  });
  it("names text before the first heading with the fallback", () => {
    const loose = reviewDocOf([{ kind: "paragraph", text: "Nešto prije naslova." }]);
    expect(outlineRows(loose, "all", -1, "Rad")[0]!.heading).toBe("Rad");
  });
});

describe("seamRows", () => {
  it("over the whole work shows only the seams between chapters", () => {
    const rows = seamRows(doc, "all", -1);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ end: "Zadnja rečenica uvoda.", start: "Metoda koristi RAZ i DVA." });
  });
  it("in a chapter shows the seams between its paragraphs", () => {
    const rows = seamRows(doc, "chapter", 0);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ end: "Druga rečenica uvoda!", start: "Treća rečenica uvoda." });
  });
  it("has none for a single paragraph", () => {
    expect(seamRows(reviewDocOf([{ kind: "paragraph", text: "Samo jedan." }]), "all", -1)).toEqual([]);
  });
});

describe("termRows", () => {
  it("finds abbreviations and the words used more than once, most often first", () => {
    const { abbreviations, terms } = termRows(doc, "all", -1);
    expect(abbreviations).toEqual(["RAZ", "DVA"]);
    expect(terms[0]).toEqual({ term: "rečenica", count: 4 });
    expect(terms.find((t) => t.term === "metoda")).toEqual({ term: "metoda", count: 2 });
    expect(terms.some((t) => t.term === "prva")).toBe(false);
  });
  it("cuts the list at 35 terms", () => {
    const words = Array.from({ length: 60 }, (_, i) => `rijec${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}x`);
    const big = reviewDocOf([{ kind: "paragraph", text: `${words.join(" ")} ${words.join(" ")}` }]);
    expect(termRows(big, "all", -1).terms).toHaveLength(TERMS_SHOWN);
  });
  it("leaves out the citation mark", () => {
    const withMark = reviewDocOf([{ kind: "paragraph", text: "Tekst\u{FFFC}tekst tekst tekst" }]);
    expect(termRows(withMark, "all", -1).terms).toEqual([{ term: "tekst", count: 4 }]);
  });
});
