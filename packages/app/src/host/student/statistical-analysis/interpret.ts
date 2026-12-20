import type { AnalysisResponse } from "../../analysis/api/run";
import { fixed2, integer, noLeadingZero, percentOne } from "./number-format";
import { statisticalAnalysisText as t } from "./messages.hr";

type Result = AnalysisResponse["result"];
const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");

/** Strength of |r| by the usual Cohen bands; the wording describes the figure, it never ranks people. */
export function correlationStrength(r: number): keyof typeof t.interpretation.strength {
  const size = Math.abs(r);
  if (size < 0.1) return "negligible";
  if (size < 0.3) return "weak";
  if (size < 0.5) return "moderate";
  return "strong";
}

/**
 * STE-STA-1: one interpretation sentence per variable (or pair) of a result, in the server's order.
 * A value the server could not define (`null`) is said so and never read as 0. A correlation result ends with
 * the sentence that correlation is not causation. Empty result: no sentences.
 */
export function interpretResult(result: Result): string[] {
  const x = t.interpretation;
  switch (result.kind) {
    case "descriptive":
      return result.columns.map((c) => {
        const mean = fixed2(c.mean);
        const base = mean === null
          ? fill(x.descriptiveUndefined, { name: c.name, n: integer(c.n) })
          : fill(x.descriptive, { name: c.name, mean, sd: fixed2(c.sd) ?? t.apa.undefinedCell, n: integer(c.n) });
        return c.missing > 0 ? base + fill(x.descriptiveMissing, { missing: integer(c.missing) }) : base;
      });
    case "frequencies":
      return result.columns.map((c) => {
        const leaderCount = c.values.reduce((max, v) => Math.max(max, v.count), 0);
        if (leaderCount === 0) return fill(x.frequencyNone, { name: c.name });
        const leaders = c.values.filter((v) => v.count === leaderCount);
        const share = percentOne(c.n > 0 ? leaderCount / c.n : null) ?? t.apa.undefinedCell;
        const common = { name: c.name, count: integer(leaderCount), n: integer(c.n), share };
        return leaders.length === 1
          ? fill(x.frequencyOne, { ...common, value: leaders[0]!.value })
          : fill(x.frequencyTie, { ...common, values: leaders.map((v) => `„${v.value}”`).join(", ") });
      });
    case "correlation": {
      if (result.pairs.length === 0) return [];
      const sentences = result.pairs.map((p) => {
        const r = noLeadingZero(p.r);
        if (p.r === null || r === null) return fill(x.correlationUndefined, { a: p.a, b: p.b, n: integer(p.n) });
        const strength = correlationStrength(p.r);
        const direction = strength === "negligible" ? "" : p.r > 0 ? x.direction.positive : x.direction.negative;
        return fill(x.correlation, { a: p.a, b: p.b, strength: x.strength[strength], direction, r, n: integer(p.n) });
      });
      return [...sentences, x.correlationNote];
    }
  }
}
