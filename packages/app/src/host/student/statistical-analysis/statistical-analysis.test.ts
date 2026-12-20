// STE-STA-1: interpretation sentence and APA table of an analysis result. Data is invented.
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../../../scripts/forbidden-terms/terms.ts";
import type { AnalysisResponse } from "../../analysis/api/run";
import { apaTableToHtml, apaTableToText, buildApaTables } from "./apa-table";
import { correlationStrength, interpretResult } from "./interpret";
import { statisticalAnalysisText } from "./messages.hr";
import { noLeadingZero } from "./number-format";

type Result = AnalysisResponse["result"];
const descriptive = (mean: number | null, missing = 0): Result => ({
  kind: "descriptive",
  columns: [{ name: "ocjena", n: 20, missing, mean, sd: mean === null ? null : 1.234, median: 3.5, min: 1, q1: 2, q3: 4, max: 5 }],
} as Result);
const correlation = (r: number | null): Result => ({
  kind: "correlation",
  pairs: [{ a: "sati", b: "bodovi", n: 18, r }],
} as Result);
const frequencies = (values: { value: string; count: number }[], n: number, otherCount = 0): Result => ({
  kind: "frequencies",
  columns: [{ name: "smjer", n, missing: 0, otherCount, values: values.map((v) => ({ ...v, share: v.count / n })) }],
} as Result);

describe("interpretResult", () => {
  it("descriptive: mean and SD with the decimal comma", () => {
    expect(interpretResult(descriptive(3.456))).toEqual(["Za varijablu „ocjena” srednja vrijednost iznosi 3,46 (SD = 1,23, n = 20)."]);
  });
  it("descriptive: undefined mean is said so, never 0; missing values are mentioned", () => {
    const [sentence] = interpretResult(descriptive(null, 2));
    expect(sentence).toContain("nije definirana");
    expect(sentence).not.toContain("0,00");
    expect(sentence).toContain("Nedostaje vrijednosti: 2.");
  });
  it("correlation: strength, direction, no leading zero, ends with the causation note", () => {
    expect(interpretResult(correlation(-0.62))).toEqual([
      "Između varijabli „sati” i „bodovi” povezanost je jaka i negativna (r = -,62, n = 18).",
      statisticalAnalysisText.interpretation.correlationNote,
    ]);
  });
  it("correlation: negligible has no direction; undefined r is not read as 0", () => {
    expect(interpretResult(correlation(0.04))[0]).toBe("Između varijabli „sati” i „bodovi” povezanost je zanemariva (r = ,04, n = 18).");
    expect(interpretResult(correlation(null))[0]).toContain("nije definirana");
  });
  it("strength bands", () => {
    expect([0.05, 0.1, 0.29, 0.3, 0.49, 0.5, -0.9].map(correlationStrength)).toEqual(["negligible", "weak", "weak", "moderate", "moderate", "strong", "strong"]);
  });
  it("frequencies: one leader, a tie, no values", () => {
    expect(interpretResult(frequencies([{ value: "A", count: 5 }, { value: "B", count: 3 }], 8))[0]).toBe("U varijabli „smjer” najčešća je vrijednost „A” (5 od 8, 62,5 %).");
    expect(interpretResult(frequencies([{ value: "A", count: 4 }, { value: "B", count: 4 }], 8))[0]).toContain("jednako su česte vrijednosti „A”, „B”");
    expect(interpretResult(frequencies([], 0))[0]).toContain("nema vrijednosti");
  });
  it("empty result gives no sentence", () => {
    expect(interpretResult({ kind: "correlation", pairs: [] } as Result)).toEqual([]);
    expect(interpretResult({ kind: "descriptive", columns: [] } as Result)).toEqual([]);
  });
});

describe("buildApaTables", () => {
  it("descriptive: one table, two decimals, n.d. instead of 0 with the note", () => {
    const [table] = buildApaTables(descriptive(null));
    expect(table!.label).toBe("Tablica 1");
    expect(table!.header).toEqual(["Varijabla", "n", "M", "SD", "Mdn", "Min", "Maks"]);
    expect(table!.rows[0]).toEqual(["ocjena", "20", "n.d.", "n.d.", "3,50", "1,00", "5,00"]);
    expect(table!.note).toContain("n.d. = nije definirano.");
  });
  it("frequencies: one table per variable, numbered on, with the 'other' line", () => {
    const tables = buildApaTables(frequencies([{ value: "A", count: 6 }], 8, 2), 3);
    expect(tables).toHaveLength(1);
    expect(tables[0]!.label).toBe("Tablica 3");
    expect(tables[0]!.rows).toEqual([["A", "6", "75,0"], ["Ostale vrijednosti", "2", "25,0"]]);
  });
  it("correlation: lower triangle, diagonal as a dash, r without a leading zero", () => {
    const result = { kind: "correlation", pairs: [
      { a: "x", b: "y", n: 10, r: 0.5 }, { a: "x", b: "z", n: 10, r: -0.25 }, { a: "y", b: "z", n: 10, r: null },
    ] } as Result;
    const [table] = buildApaTables(result);
    expect(table!.header).toEqual(["Varijabla", "1", "2"]);
    expect(table!.rows).toEqual([["1. x", "—", ""], ["2. y", ",50", "—"], ["3. z", "-,25", "n.d."]]);
  });
  it("empty result gives no table", () => {
    expect(buildApaTables({ kind: "correlation", pairs: [] } as Result)).toEqual([]);
  });
  it("noLeadingZero keeps values over one", () => {
    expect(noLeadingZero(1.5)).toBe("1,50");
    expect(noLeadingZero(-0.001)).toBe(",00");
    expect(noLeadingZero(-0.5)).toBe("-,50");
  });
});

describe("serialisation for insertion", () => {
  const hostile = { kind: "frequencies", columns: [{ name: "<b>x</b>", n: 1, missing: 0, otherCount: 0, values: [{ value: "a\tb\"&", count: 1, share: 1 }] }] } as Result;
  it("HTML escapes every text from the data", () => {
    const html = apaTableToHtml(buildApaTables(hostile)[0]!);
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain("a\tb&quot;&amp;");
    expect(html.startsWith("<p><strong>Tablica 1</strong></p>")).toBe(true);
  });
  it("text is tab separated and data cannot add columns or lines", () => {
    const text = apaTableToText(buildApaTables(hostile)[0]!);
    const rows = text.split("\n");
    expect(rows[2]).toBe("Vrijednost\tf\t%");
    expect(rows[3]!.split("\t")).toHaveLength(3);
  });
});

describe("texts", () => {
  it("contain no forbidden term", () => {
    const all = JSON.stringify(statisticalAnalysisText);
    expect(findForbiddenTerms(all, "hr")).toEqual([]);
  });
});
