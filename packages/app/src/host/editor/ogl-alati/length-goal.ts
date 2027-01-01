// ED-NOV-03: the faculty's length rule when it is set in cards or in characters (Lekta package, format-rules route).
// Words and pages keep their own lines; nothing here invents a size or a goal the rule does not state.
import type { FacultyRule } from "../format-check/format-rules-port";

export const CARD_CHARS = 1800;

export type LengthGoal = {
  readonly unit: "cards" | "chars";
  readonly min: number | null;
  readonly max: number | null;
  readonly target: number | null;
  /** Characters with spaces in one card; only read when `unit` is "cards". */
  readonly cardChars: number;
  readonly verified: boolean;
};

const positive = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

function goalOf(rule: FacultyRule): LengthGoal | null {
  const kind = rule.ruleId.split("--").at(-1) ?? "";
  if (typeof rule.value !== "object" || rule.value === null || Array.isArray(rule.value)) return null;
  const value = rule.value as Readonly<Record<string, unknown>>;
  const verified = rule.status === "verified";
  const bounds = { min: positive(value.min), max: positive(value.max), target: positive(value.target) };
  const bounded = bounds.min !== null || bounds.max !== null || bounds.target !== null;
  if (kind === "word-count" && value.unit === "kartica") return bounded ? { unit: "cards", ...bounds, cardChars: CARD_CHARS, verified } : null;
  if (kind === "page-count") {
    const cards = positive(value.kartice), size = positive(value.znakovaPoKartici);
    return cards === null || size === null ? null : { unit: "cards", min: null, max: null, target: cards, cardChars: size, verified };
  }
  if (kind === "char-count") return bounded ? { unit: "chars", ...bounds, cardChars: CARD_CHARS, verified } : null;
  return null;
}

/** A confirmed rule before a recommendation; null when no rule states a length in cards or characters. */
export function lengthGoalOf(rules: readonly FacultyRule[]): LengthGoal | null {
  const goals = rules.map(goalOf).filter((g): g is LengthGoal => g !== null);
  return goals.find((g) => g.verified) ?? goals[0] ?? null;
}

/** The work measured in the goal's unit. Cards are cut to two decimals, so a goal is never shown as met early. */
export const measureIn = (goal: LengthGoal, chars: number): number =>
  goal.unit === "chars" ? chars : Math.floor((chars * 100) / goal.cardChars) / 100;
