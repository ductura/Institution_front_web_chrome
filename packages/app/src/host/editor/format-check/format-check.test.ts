import { describe, expect, it } from "vitest";

import { checkFormat, wordsOf, type FormatRules } from "./format-check";
import { linesOf, summaryOf } from "./panel-model";
import type { TextNode } from "../../student/submission/work-read";

const p = (text: string): TextNode => ({ type: "paragraph", children: [{ text, marks: [] }] });
const h = (text: string): TextNode => ({ type: "heading", level: 1, children: [{ text, marks: [] }] });
const RULES: FormatRules = { wordMin: 5, wordMax: 12, minSources: 2, requiredSections: ["Uvod", "Zaključak"], citationStyle: "fpzg", font: null, size: null, spacing: null };
const status = (nodes: TextNode[], rules: Partial<FormatRules> = {}) =>
  Object.fromEntries(checkFormat(nodes, { ...RULES, ...rules }).items.map((i) => [i.id, i.status]));

const GOOD = [h("1. Uvod"), p("Ogledni kompost raste (Horvat, 2019: 4) svaki dan."), h("Zaključak"), h("Literatura"), p("Horvat, A. (2019) Kompost."), p("Kovač, B. (2020) Vrt.")];

describe("checkFormat", () => {
  it("passes a text that follows every rule, leaving the literature out of the word count", () => {
    const result = checkFormat(GOOD, RULES);
    expect(result.deviations).toBe(0);
    expect(status(GOOD)).toMatchObject({ words: "ok", sources: "ok", sections: "ok", citations: "ok", font: "unavailable", size: "unavailable", spacing: "unavailable" });
    expect(result.items[0]?.values.n).toBe(8);
  });
  it("counts sources cited as nodes: their derived list is not in the text, and a typed list still counts", () => {
    const cited = [h("Uvod"), p("Ogledni kompost raste   svaki dan."), h("Zaključak")];
    const rules = { ...RULES, requiredSections: ["Uvod", "Literatura"] };
    const of = (nodes: TextNode[], n?: number) => Object.fromEntries(checkFormat(nodes, rules, n).items.map((i) => [i.id, i]));
    expect(of(cited, 2)).toMatchObject({ sources: { status: "ok", values: { n: 2 } }, sections: { status: "ok" } });
    expect(of(cited, 1)).toMatchObject({ sources: { status: "deviation", values: { n: 1, min: 2 } }, sections: { status: "ok" } });
    expect(of(cited)).toMatchObject({ sources: { status: "deviation", values: { n: 0 } }, sections: { status: "deviation" } });
    expect(of(GOOD, 1)).toMatchObject({ sources: { status: "ok", values: { n: 2 } } });
  });
  it("names each deviation and nothing else", () => {
    const bad = [h("Uvod"), p("Premalo (Horvat 2019)."), h("Literatura"), p("Jedan izvor.")];
    expect(status(bad)).toMatchObject({ words: "deviation", sources: "deviation", sections: "deviation", citations: "deviation" });
    expect(checkFormat(bad, RULES).items.find((i) => i.id === "sections")?.values.names).toBe("Zaključak");
    const long = [GOOD[0]!, p("Ogledni kompost raste (Horvat, 2019: 4) " + "riječ ".repeat(10)), ...GOOD.slice(2)];
    expect(checkFormat(long, RULES).deviations).toBe(1);
    expect(status(long)).toMatchObject({ words: "deviation", sources: "ok", sections: "ok", citations: "ok" });
    expect(status([h("Uvod"), p("riječ ".repeat(13))], { requiredSections: [], minSources: 0 })).toMatchObject({ words: "deviation", sources: "none", sections: "none" });
  });
  it("leaves unset rules out and flags a numeric citation as outside the FPZG form", () => {
    expect(status(GOOD, { wordMin: null, wordMax: null, minSources: 0, requiredSections: [] })).toMatchObject({ words: "none", sources: "none", sections: "none" });
    expect(status([p("Tvrdnja [1] bez imena.")], {})).toMatchObject({ citations: "deviation" });
    expect(status([p("Tvrdnja [izvor] čeka izvor.")], {})).toMatchObject({ citations: "ok" });
  });
  it("accepts FPZG forms with several authors and a suffix, and an empty text deviates instead of passing", () => {
    expect(status([p("A (Becker, Strauss, 2007a: 9) i (Horvat, 2019).")])).toMatchObject({ citations: "ok" });
    expect(status([])).toMatchObject({ words: "deviation", sections: "deviation", sources: "deviation" });
  });
  it.each([["apa", "APA"], ["ieee", "IEEE"], ["fusnote", "Fusnote"]] as const)("names the style %s without judging it by the FPZG form", (citationStyle, name) => {
    const result = checkFormat([h("Uvod"), p("Prema izvoru [1] i (Horvat 2019).")], { ...RULES, wordMin: null, wordMax: null, minSources: 0, requiredSections: [], citationStyle });
    expect(result.deviations).toBe(0);
    expect(result.firstCitation).toBeUndefined();
    const line = linesOf(result).find((l) => l.id === "citations");
    expect(line?.label).toBe("Navođenje");
    expect(line?.state).toBe("pravilo");
    expect(line?.detail).toContain(name);
  });
  it("counts words, not punctuation", () => { expect(wordsOf("Jedan, dva — tri.")).toBe(3); });
  it("names a font rule from Lekta without judging the text, and says so in words", () => {
    const result = checkFormat(GOOD, { ...RULES, font: "Times New Roman", size: 12, spacing: 1.5 });
    expect(result.items.filter((i) => i.status === "rule").map((i) => i.values.value)).toEqual(["Times New Roman", "12 pt", "1.5"]);
    expect(linesOf(result).find((l) => l.id === "font")?.detail).toContain("Times New Roman");
    expect(summaryOf(result)).toBe("Nema odstupanja od pravila oblika.");
  });
});
