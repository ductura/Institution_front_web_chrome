// ED-ODABIR-KRATKI: the sentence and the paragraph around a caret. Every text here is invented.
import { describe, expect, it } from "vitest";

import { unitSpan } from "./selection-unit";

const cut = (text: string, offset: number, unit: "sentence" | "paragraph") => {
  const s = unitSpan(text, offset, unit);
  return s === null ? null : text.slice(s.from, s.to);
};

describe("unitSpan", () => {
  it("finds the one sentence around the caret", () => {
    const text = "Svaka priprema obroka ostavlja trag. Drugi dio slijedi.";
    expect(cut(text, 8, "sentence")).toBe("Svaka priprema obroka ostavlja trag.");
    expect(cut(text, 40, "sentence")).toBe("Drugi dio slijedi.");
  });
  it("does not end a sentence at an abbreviation, a year or a decimal comma", () => {
    const text = "Npr. u 2025. godini promjena je iznosila 2,5 posto.";
    expect(cut(text, 20, "sentence")).toBe(text);
  });
  it("gives the whole paragraph without the spaces around it", () => {
    expect(cut("  Rad na primjeru. Drugi.  ", 5, "paragraph")).toBe("Rad na primjeru. Drugi.");
  });
  it("gives nothing in an empty paragraph", () => {
    expect(cut("", 0, "sentence")).toBeNull();
    expect(cut("   ", 1, "paragraph")).toBeNull();
  });
  it("keeps an inline atom (a footnote) inside its sentence", () => {
    const text = "Rad na primjeru.￼ Drugi.";
    expect(cut(text, 3, "sentence")).toBe("Rad na primjeru.￼");
  });
});
