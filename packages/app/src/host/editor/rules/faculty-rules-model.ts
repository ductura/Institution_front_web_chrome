// WEB-LEKTA-PRAVILA: the faculty's real rules (SRV-LEKTA-VEZA, extended format-rules route) as lines for the
// "Zahtjevi rada" dialog. Pure: no network, no React. An unverified rule is always a recommendation.
import type { FacultyRule, FacultyRules, RulesRead } from "../format-check/format-rules-port";
import type { FormatRules } from "../format-check/format-check";
import { rulesHr as t } from "./messages.hr";
import { checkIdOf, styleText, valueText, type CheckId } from "./rule-values";

export type FacultyView =
  | { readonly kind: "unavailable" }
  | {
      readonly kind: "ready";
      readonly profileId: string;
      readonly packageVersion: string;
      readonly citationStyle: string;
      readonly font: string | null;
      readonly size: number | null;
      readonly spacing: number | null;
      readonly verified: readonly FacultyRule[];
      readonly recommended: readonly FacultyRule[];
    };

/** `null` while loading; `unavailable` when the server gave no package (null, 404, 401, failure). */
export function facultyViewOf(read: RulesRead | null): FacultyView | null {
  if (read === null) return null;
  if (read.kind !== "ready" || read.faculty === null) return { kind: "unavailable" };
  return viewOf(read.rules, read.faculty);
}

function viewOf(rules: FormatRules, faculty: FacultyRules): FacultyView {
  return {
    kind: "ready",
    profileId: faculty.profileId,
    packageVersion: faculty.packageVersion,
    citationStyle: faculty.citationStyle ?? rules.citationStyle,
    font: rules.font, size: rules.size, spacing: rules.spacing,
    verified: faculty.rules.filter((r) => r.status === "verified"),
    recommended: faculty.rules.filter((r) => r.status === "unverified"),
  };
}

type ReadyView = Extract<FacultyView, { kind: "ready" }>;
export type FormatLine = {
  readonly check: CheckId;
  readonly label: string;
  readonly value: string | null;
  /** "none": neither the package nor the assignment sets it. */
  readonly status: FacultyRule["status"] | "none";
};

/** The sample's fixed rows, each from the package's own rule (a confirmed one first), else from the assignment's
    format, which nobody confirmed. Rules shown in a row leave the lists under it. */
export function formatLinesOf(view: ReadyView): { lines: FormatLine[]; verified: FacultyRule[]; recommended: FacultyRule[] } {
  const f = t.facultyRules, l = t.lines;
  const given: readonly (readonly [CheckId, string, string | null])[] = [
    ["font", f.font, view.font],
    ["font-size", f.size, view.size === null ? null : valueText(view.size, "font-size")],
    ["line-spacing", f.spacing, view.spacing === null ? null : valueText(view.spacing)],
    ["margins", l.margins, null],
    ["justify", l.justify, null],
    ["paper-size", l.paper, null],
    ["citation-style", f.citation, view.citationStyle ? styleText(view.citationStyle) : null],
  ];
  const used = new Set<FacultyRule>();
  const lines = given.map(([check, label, fallback]): FormatLine => {
    const rule = [...view.verified, ...view.recommended].find((r) => checkIdOf(r.ruleId) === check && valueText(r.value, r.ruleId) !== "");
    if (rule) {
      used.add(rule);
      return { check, label, value: valueText(rule.value, rule.ruleId), status: rule.status };
    }
    return { check, label, value: fallback, status: fallback === null ? "none" : "unverified" };
  });
  const left = (rules: readonly FacultyRule[]) => rules.filter((r) => !used.has(r));
  return { lines, verified: left(view.verified), recommended: left(view.recommended) };
}
