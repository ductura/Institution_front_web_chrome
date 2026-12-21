import { describe, expect, it, vi } from "vitest";

import { grammarLint } from "../lekta-core/lekta-advice.mjs";
import { byChangedParagraph } from "./changed-paragraphs";

// Invented sentences that trip several of Lekta's rules, one clean one and an empty paragraph.
const PARAGRAPHS = [
  "Rezultat je točan ali nepotpun, a uzorak je sa autom dopremljen.",
  "Kompost se okreće svaki tjedan.",
  "",
  "Mjerenje je bazirano na dnevnoj bazi, a slijedeći korak je najoptimalniji.",
  "Rezultat je točan ali nepotpun, a uzorak je sa autom dopremljen.",
];

const counted = () => {
  const lint = vi.fn(grammarLint);
  return { lint, cached: byChangedParagraph(lint) };
};

describe("byChangedParagraph", () => {
  it("answers as Lekta does over the whole text, on the first and on a repeated run", () => {
    const { lint, cached } = counted();
    const whole = grammarLint(PARAGRAPHS);
    expect(whole.length).toBeGreaterThan(3);
    expect(cached(PARAGRAPHS)).toEqual(whole);
    expect(cached(PARAGRAPHS)).toEqual(whole);
    expect(lint).toHaveBeenCalledTimes(1);
  });

  it("runs the check over the changed paragraph only and moves the others with their place", () => {
    const { lint, cached } = counted();
    cached(PARAGRAPHS);
    const edited = ["Novi odlomak sa izvorom.", ...PARAGRAPHS];
    expect(cached(edited)).toEqual(grammarLint(edited));
    expect(lint.mock.calls[1]![0]).toEqual(["Novi odlomak sa izvorom."]);
  });

  it("forgets a paragraph that left the text", () => {
    const { lint, cached } = counted();
    cached(PARAGRAPHS);
    cached(PARAGRAPHS.slice(1, 3));
    cached(PARAGRAPHS);
    expect(lint.mock.calls.map((call) => call[0].length)).toEqual([4, 2]);
  });

  it("asks nothing for an empty text", () => {
    const { lint, cached } = counted();
    expect(cached([])).toEqual([]);
    expect(lint).not.toHaveBeenCalled();
  });
});
