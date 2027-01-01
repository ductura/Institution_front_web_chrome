// WEB-LEKTA-SAVJETI: Lekta's advice over the editor's blocks. Invented text only.
import { describe, expect, it } from "vitest";
import { runAdvice, type AdviceBlock, type AdviceKind } from "./advice";

const ALL = new Set<AdviceKind>(["lang", "numcons", "cite"]);
const p = (text: string): AdviceBlock => ({ kind: "paragraph", text });
const h = (text: string, level = 1): AdviceBlock => ({ kind: "heading", text, level });

describe("runAdvice", () => {
  it("finds language advice and points at the block it is in", () => {
    const hits = runAdvice([h("1. Uvod"), p("Prvi odlomak bez ičega."), p("Razgovarali smo sa autorom knjige.")], ALL, 2026);
    const lang = hits.filter((x) => x.kind === "lang");
    expect(lang.length).toBeGreaterThan(0);
    expect(lang.every((x) => x.block === 2)).toBe(true);
    expect(lang[0]!.note).toMatch(/„s”/u);
  });

  it("finds the same quantity written with different values", () => {
    const hits = runAdvice([
      p("Konstrukcija ima 13 okvira od čelika i stup visine 2 m."),
      p("U nastavku se opisuje kako je 16 okvira od čelika postavljeno na stup visine 2,5 m."),
    ], ALL, 2026);
    const num = hits.filter((x) => x.kind === "numcons");
    expect(num.map((x) => x.block)).toEqual(expect.arrayContaining([0, 1]));
    expect(num[0]!.note).toMatch(/\//u);
  });

  it("reads quoting and the reference list, by block, not Lekta's 1-based paragraph", () => {
    const hits = runAdvice([
      h("1. Uvod"),
      p("Više o tome vidi na https://primjer.hr/stranica u tekstu."),
      h("Literatura"),
      p("Horvat, A. Knjiga bez godine. Zagreb: Izdavač."),
      p("Kovač, B. (2099). Knjiga iz budućnosti. Zagreb: Izdavač."),
    ], ALL, 2026);
    const cite = hits.filter((x) => x.kind === "cite");
    expect(cite.find((x) => x.block === 1)?.note).toMatch(/[Pp]oveznic/u);
    expect(cite.find((x) => x.block === 3)?.note).toMatch(/godin/u);
    expect(cite.find((x) => x.block === 4)?.note).toMatch(/2099/u);
  });

  it("does not repeat what Pregled already shows: a heading ending in a full stop", () => {
    const hits = runAdvice([h("Uvod."), p("Tekst.")], ALL, 2026);
    expect(hits.filter((x) => x.kind === "cite")).toEqual([]);
  });

  it("does not read the reference list as text for language and numbers", () => {
    const hits = runAdvice([h("Literatura"), p("Razgovori sa autorom. Zagreb: Izdavač, 2020.")], ALL, 2026);
    expect(hits.filter((x) => x.kind === "lang")).toEqual([]);
  });

  it("runs only the kinds asked for, and nothing on an empty document", () => {
    expect(runAdvice([p("Razgovarali smo sa autorom knjige.")], new Set<AdviceKind>(["cite"]), 2026)).toEqual([]);
    expect(runAdvice([], ALL, 2026)).toEqual([]);
  });
  it("shows one numbers note per block when Lekta pairs the same values with several nouns", () => {
    const hits = runAdvice([
      p("Konstrukcija ima 13 okvira od čelika i stup visine 2 m."),
      p("Kasnije je 16 okvira od čelika postavljeno na stup visine 2,5 m."),
    ], new Set<AdviceKind>(["numcons"]), 2026);
    // Before: "okvir, m" and "čelik, m" repeated "stup, m" in each block. One note per unit and values remains.
    expect(hits.map((x) => [x.block, x.note])).toEqual([
      [0, "stup, m: 2 / 2,5"], [0, "okvir, kom.: 13 / 16"], [1, "stup, m: 2 / 2,5"], [1, "okvir, kom.: 13 / 16"],
    ]);
  });
});

describe("runAdvice: statistics and units", () => {
  const notes = (text: string) => runAdvice([p(text)], new Set<AdviceKind>(["lang"]), 2026).map((x) => x.excerpt);

  it.each([
    ["Razlika je značajna (t(48) = 2,31; p = 0,000).", "p = 0,000"],
    ["Razlika nije značajna, p = 1,20.", "p = 1,20"],
    ["Pearsonova korelacija iznosi r = -1,45.", "r = -1,45"],
    ["Uzorak je težio 5kg.", "5kg"],
    ["Grijano je na 37,5°C.", "37,5°C"],
  ])("points at: %s", (text, excerpt) => {
    expect(notes(text)).toEqual([excerpt]);
  });

  it.each([
    "Razlika je značajna (t(48) = 2,31; p < 0,001).",
    "Povezanost je slaba (r = 0,21; p = 0,004), a korelacija pozitivna.",
    "Polumjer kruga je r = 2,5 i cijena p = 1,5.",
    "Uzorak je težio 5 kg, a grijan je na 37 °C.",
    "Devedesetih, odnosno 1990s, uvedena je 3g mreža i format A4.",
    "Vidi https://example.org/mjera-5km za opis.",
  ])("says nothing about: %s", (text) => {
    expect(notes(text)).toEqual([]);
  });

  it("does not read the reference list", () => {
    expect(runAdvice([h("Literatura"), p("Horvat, A. (2020). Mase od 5kg. Zagreb.")], new Set<AdviceKind>(["lang"]), 2026)).toEqual([]);
  });
});
