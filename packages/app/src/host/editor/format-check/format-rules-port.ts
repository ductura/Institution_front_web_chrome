// WEB-V17-FORMAT-CHECK: the assignment's format rules (student.assignment-format-rules-third.get) over the shared client.
import { createApi } from "../../../../../../src/client/api.ts";

import { SERVER_STYLE_IDS } from "../citation-styles/catalog";
import type { FormatRules } from "./format-check";

/** SRV-LEKTA-VEZA: one rule of the faculty's Lekta package; `unverified` is a recommendation, not a confirmed rule. */
export type FacultyRule = {
  readonly ruleId: string;
  readonly label: string;
  readonly category: string;
  readonly value: unknown;
  readonly status: "verified" | "unverified";
};
export type FacultyRules = {
  readonly profileId: string;
  readonly packageVersion: string;
  readonly citationStyle: string | null;
  /** The faculty's title-page template (Lekta); null when it has none. */
  readonly titlePageTemplateId?: string | null;
  /** The lines of a table; without it, a line around every cell. */
  readonly tableLines?: "grid" | "three";
  readonly rules: readonly FacultyRule[];
};

export type RulesRead =
  | { readonly kind: "ready"; readonly rules: FormatRules; readonly faculty: FacultyRules | null }
  | { readonly kind: "signIn" | "notFound" | "unavailable" };

type Answer = { ok: true; body: unknown } | { ok: false; status?: number; code?: string };
export type ReadRules = (assignmentId: string) => Promise<Answer>;

const readRules: ReadRules = (assignmentId) => createApi()("student.assignment-format-rules-third.get", {
  params: { assignmentId }, query: {}, body: undefined,
}) as ReturnType<ReadRules>;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const limit = (value: unknown) => value === null || (typeof value === "number" && Number.isFinite(value) && value >= 1);
const text = (value: unknown) => value === null || (typeof value === "string" && value !== "");

/** A body that is not the contract's shape is `unavailable`, never an empty rule set that would show "all fine". */
export function rulesOf(body: unknown): FormatRules | null {
  if (!isRecord(body)) return null;
  const { wordMin, wordMax, minSources, requiredSections, citationStyle, font, size, spacing } = body;
  if (!limit(wordMin) || !limit(wordMax) || !limit(size) || !limit(spacing) || !text(font)) return null;
  if (typeof minSources !== "number" || !Number.isInteger(minSources) || minSources < 0) return null;
  if (!Array.isArray(requiredSections) || !requiredSections.every((s) => typeof s === "string" && s.trim() !== "")) return null;
  if (!SERVER_STYLE_IDS.some((id) => id === citationStyle)) return null;
  return { wordMin, wordMax, minSources, requiredSections, citationStyle, font, size, spacing } as FormatRules;
}

const slug = /^[a-z0-9]+(-[a-z0-9]+)*$/u;
const str = (value: unknown, max: number): value is string => typeof value === "string" && value !== "" && value.length <= max;

/** The extended part of the answer. Absent or not the contract's shape is `null` ("nedostupno"), never an empty list of rules. */
export function facultyRulesOf(body: unknown): FacultyRules | null {
  if (!isRecord(body) || !isRecord(body.facultyRules)) return null;
  const { profileId, packageVersion, citationStyle, titlePageTemplateId, tableLines, rules } = body.facultyRules;
  if (!str(profileId, 120) || !slug.test(profileId) || typeof packageVersion !== "string" || !/^\d+\.\d+\.\d+$/u.test(packageVersion)) return null;
  if (citationStyle !== null && !(str(citationStyle, 40) && slug.test(citationStyle))) return null;
  if (!Array.isArray(rules) || rules.length > 200) return null;
  const list: FacultyRule[] = [];
  for (const rule of rules) {
    if (!isRecord(rule) || !str(rule.ruleId, 120) || !str(rule.label, 200) || !str(rule.category, 40)) return null;
    if (rule.status !== "verified" && rule.status !== "unverified") return null;
    list.push({ ruleId: rule.ruleId, label: rule.label, category: rule.category, value: rule.value, status: rule.status });
  }
  // An older or unreadable id only means the general title page, never "no rules".
  const template = str(titlePageTemplateId, 120) && slug.test(titlePageTemplateId) ? titlePageTemplateId : null;
  return { profileId, packageVersion, citationStyle, ...(template ? { titlePageTemplateId: template } : {}), ...(tableLines === "three" || tableLines === "grid" ? { tableLines } : {}), rules: list };
}

/** Someone else's assignment answers 404 like a missing one (`notFound`). */
export async function readFormatRules(assignmentId: string, read: ReadRules = readRules): Promise<RulesRead> {
  const result: Answer = await read(assignmentId).catch((): Answer => ({ ok: false }));
  if (result.ok) {
    const rules = rulesOf(result.body);
    return rules === null ? { kind: "unavailable" } : { kind: "ready", rules, faculty: facultyRulesOf(result.body) };
  }
  if (result.status === 401) return { kind: "signIn" };
  if (result.status === 404) return { kind: "notFound" };
  return { kind: "unavailable" };
}
