// WEB-LEKTA-PRAVILA: the faculty's real rules (SRV-LEKTA-VEZA, extended format-rules route) as lines for the
// "Zahtjevi rada" dialog. Pure: no network, no React. An unverified rule is always a recommendation.
import type { FacultyRule, FacultyRules, RulesRead } from "../format-check/format-rules-port";
import type { FormatRules } from "../format-check/format-check";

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

/** A rule's value as plain text; objects and arrays are shown compactly and never as "[object Object]". */
export function valueText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  const text = JSON.stringify(value);
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}
