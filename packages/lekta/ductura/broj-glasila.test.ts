// Izmisljeni zapisi (nikad stvarni studentski radovi).
import { describe, expect, it } from "vitest";
import { extractReferences } from "../src/citations/author-year.ts";

const zapisi = (...redci: string[]) =>
  extractReferences([{ index: 1, text: "Literatura", headingLevel: 1 }, ...redci.map((text, i) => ({ index: i + 2, text }))], "hr").entries
    .map((e: { text: string }) => e.text);

describe("broj glasila na kraju popisa (prilagodba author-year.ts)", () => {
  it("broj na zasebnom retku iza potpunog broja glasila ne ulazi u zapis", () => {
    const zakon = "Izmisljeni zakon, Narodne novine br. 12/20, 123/2021.";
    expect(zapisi(zakon, "7", "8")).toEqual([zakon]);
  });

  it("dug niz znamenki ne usporava citanje literature", () => {
    const t = performance.now();
    zapisi(`Izmisljeni zakon, Narodne novine br. 12/20 ${"0".repeat(100_000)}`, "7");
    expect(performance.now() - t).toBeLessThan(2000);
  });
});
