import { describe, expect, it } from "vitest";

import { sentenceCountLabel, sentenceStats, splitSentences, wordCountLabel } from "./sentence-length";

it("wordCountLabel uses Croatian plural forms", () => {
  expect([1, 2, 5, 11, 21].map(wordCountLabel)).toEqual(["1 riječ", "2 riječi", "5 riječi", "11 riječi", "21 riječ"]);
});

describe("splitSentences", () => {
  it("splits on full stop, question and exclamation marks", () => {
    expect(splitSentences("Prva rečenica. Druga? Treća!")).toEqual(["Prva rečenica.", "Druga?", "Treća!"]);
  });
  it("keeps multiple punctuation together and drops empty text", () => {
    expect(splitSentences("Stvarno?! Da...")).toEqual(["Stvarno?!", "Da..."]);
    expect(splitSentences("")).toEqual([]);
    expect(splitSentences("   ")).toEqual([]);
  });
  it("does not cut at abbreviations or decimal points", () => {
    expect(splitSentences("Vidi čl. 5 i iznos 3.5 posto.")).toEqual(["Vidi čl. 5 i iznos 3.5 posto."]);
    expect(splitSentences("Radio je dr. sc. Ivić. Zatim je otišao.")).toHaveLength(2);
  });
});

describe("sentenceStats", () => {
  it("gives the longest sentence 100 percent and the rest in proportion", () => {
    const r = sentenceStats("Jedan dva. Jedan dva tri četiri.");
    expect(r.max).toBe(4);
    expect(r.totalWords).toBe(6);
    expect(r.sentences.map((s) => s.width)).toEqual([50, 100]);
  });
  it("a single sentence is the whole bar and empty text has none", () => {
    expect(sentenceStats("Samo jedna rečenica.").sentences[0]?.width).toBe(100);
    expect(sentenceStats("").sentences).toEqual([]);
  });
});

describe("sentenceCountLabel", () => {
  it("uses the Croatian forms", () => {
    expect(sentenceCountLabel(1)).toBe("1 rečenica");
    expect(sentenceCountLabel(2)).toBe("2 rečenice");
    expect(sentenceCountLabel(5)).toBe("5 rečenica");
    expect(sentenceCountLabel(11)).toBe("11 rečenica");
    expect(sentenceCountLabel(22)).toBe("22 rečenice");
  });
});
