// LM-D12-WEB: the defence cards. Invented text only.
import { describe, expect, it } from "vitest";
import { promptFor } from "../assistant-chat/defense-prompts";
import type { AdviceBlock } from "../lekta-core/advice";
import { defenseCards, type ChapterCard, type ConflictCard } from "./cards";

const p = (text: string): AdviceBlock => ({ kind: "paragraph", text });
const h = (text: string, level = 1): AdviceBlock => ({ kind: "heading", text, level });
const chapters = (blocks: AdviceBlock[]) => defenseCards(blocks).filter((c): c is ChapterCard => c.kind === "chapter");
const conflicts = (blocks: AdviceBlock[]) => defenseCards(blocks).filter((c): c is ConflictCard => c.kind === "conflict");

describe("defenseCards", () => {
  it("gives every heading the question of the existing list and the numbers of its own part", () => {
    const cards = chapters([
      p("Predgovor spominje 7 km."),
      h("1. Metodologija"), p("Uzorak je mjeren 12 s i opet 12 s, uz 40 % odaziva."),
      h("2. Rezultati", 2), p("Raspon je 2,5 m."),
    ]);
    expect(cards.map((c) => [c.block, c.title, c.question])).toEqual([
      [1, "1. Metodologija", promptFor("Metodologija")],
      [3, "2. Rezultati", promptFor("Rezultati")],
    ]);
    expect(cards[0]!.numbers).toEqual([{ value: "12", unit: "s", block: 2 }, { value: "40", unit: "%", block: 2 }]);
    expect(cards[1]!.numbers).toEqual([{ value: "2,5", unit: "m", block: 4 }]);
  });

  it("takes no numbers from the reference list", () => {
    const cards = chapters([
      h("Zaključak"), p("Dobit je 5 %."),
      h("5. Literatura"), p("Izmišljeni, A. (2020). Knjiga, 300 g papira."),
      h("Prilozi"), p("Tablica do 9 m."),
    ]);
    expect(cards.map((c) => c.numbers.map((n) => n.value))).toEqual([["5"], [], []]);
  });

  it("reads the same numbers on a second run", () => {
    const blocks = [h("Uvod"), p("Put je dug 3 km."), p("Ukupno 8 kg.")];
    expect(defenseCards(blocks)).toEqual(defenseCards(blocks));
    expect(chapters(blocks)[0]!.numbers).toHaveLength(2);
  });

  it("puts one card first for a quantity written with different values, with every place", () => {
    const blocks = [
      h("Uvod"),
      p("Konstrukcija ima 13 okvira od čelika."),
      p("U nastavku se opisuje kako je 16 okvira od čelika postavljeno."),
    ];
    const found = conflicts(blocks);
    expect(found.length).toBeGreaterThan(0);
    expect(found[0]!.note).toContain("13 / 16");
    expect(found[0]!.places.map((x) => x.block)).toEqual([1, 2]);
    expect(new Set(found.map((c) => c.note)).size).toBe(found.length);
    expect(defenseCards(blocks)[0]!.kind).toBe("conflict");
  });

  it("is empty for an empty work and has no chapter card without headings", () => {
    expect(defenseCards([])).toEqual([]);
    expect(defenseCards([h("   "), p("Visina je 2 m.")])).toEqual([]);
  });
});
