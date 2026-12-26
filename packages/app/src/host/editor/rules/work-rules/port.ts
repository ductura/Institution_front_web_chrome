// FAK-3 (FAK-3-SRV, part 3): which rules the student's work follows, where they come from and what is offered
// (student.work-rules.get), and the student's choice (.put). A server without the new part of the answer gives
// `inForce: null`; an answer that is not the contract's shape is `unavailable`, never "no rules".
import { createApi } from "../../../../../../../src/client/api.ts";

export type RulesMode = "unit" | "other" | "free";
const MODES = ["unit", "other", "free"] as const;
const SOURCES = ["student", "institution", "faculty", "none"] as const;
export const REASONS = ["free", "unavailable", "university", "no_unit", "no_profile", "offered", "study"] as const;
export type RulesSource = (typeof SOURCES)[number];
export type RulesReason = (typeof REASONS)[number];

export type InForce =
  | { readonly profileId: string; readonly source: Exclude<RulesSource, "none">; readonly reason: null; readonly confirmed: boolean; readonly offered: readonly string[] }
  | { readonly profileId: null; readonly source: "none"; readonly reason: RulesReason; readonly confirmed: null; readonly offered: readonly string[] };

export type WorkRules = {
  readonly mode: RulesMode;
  readonly inForce: InForce | null;
  /** False for a member of a team whose document another member holds. */
  readonly mayChoose: boolean;
  /** What the submission that holds recorded; null without one. The profile itself comes with the values (format-rules). */
  readonly submitted: SubmittedRules | null;
};

/** `source` and `reason` both null: the submission is older than this record. */
export type SubmittedRules = { readonly source: RulesSource | null; readonly reason: RulesReason | "not_computed" | null };

export type WorkRulesRead = { readonly kind: "ready"; readonly rules: WorkRules } | { readonly kind: "unavailable" };
export type SaveOutcome = "saved" | "notServed" | "notYours" | "failed";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(known: readonly T[], v: unknown): v is T => known.some((one) => one === v);
const isId = (v: unknown): v is string => typeof v === "string" && v.length <= 120 && /^[a-z0-9]+(-[a-z0-9]+)*$/u.test(v);

function inForceOf(value: unknown): InForce | null {
  if (!isRecord(value)) return null;
  const { profileId, source, reason, confirmed, offered } = value;
  if (!Array.isArray(offered) || !offered.every(isId) || !oneOf(SOURCES, source)) return null;
  if (source === "none") {
    return profileId === null && oneOf(REASONS, reason) ? { profileId: null, source, reason, confirmed: null, offered } : null;
  }
  return isId(profileId) && reason === null && typeof confirmed === "boolean" ? { profileId, source, reason: null, confirmed, offered } : null;
}

/** Undefined for an answer that is not the contract's shape. */
function submittedOf(value: unknown): SubmittedRules | null | undefined {
  if (value === undefined || value === null) return null;
  if (!isRecord(value)) return undefined;
  const { source, reason } = value;
  const known = (source === null || oneOf(SOURCES, source)) && (reason === null || reason === "not_computed" || oneOf(REASONS, reason));
  return known ? { source, reason } as SubmittedRules : undefined;
}

export function workRulesOf(body: unknown): WorkRules | null {
  if (!isRecord(body) || !oneOf(MODES, body.mode)) return null;
  const inForce = body.inForce === undefined ? null : inForceOf(body.inForce);
  if (body.inForce !== undefined && inForce === null) return null;
  const submitted = submittedOf(body.submitted);
  if (submitted === undefined) return null;
  return { mode: body.mode, inForce, mayChoose: body.mayChoose !== false, submitted };
}

export async function readWorkRules(assignmentId: string): Promise<WorkRulesRead> {
  try {
    const answer = await createApi()("student.work-rules.get", { params: { assignmentId }, query: undefined, body: undefined });
    const rules = answer.ok ? workRulesOf(answer.body) : null;
    return rules ? { kind: "ready", rules } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function saveWorkRules(assignmentId: string, mode: RulesMode, profileId: string | null): Promise<SaveOutcome> {
  try {
    const answer = await createApi()("student.work-rules.put", { params: { assignmentId }, query: undefined, body: { mode, profileId } });
    if (answer.ok) return "saved";
    return answer.status === 422 ? "notServed" : answer.status === 404 ? "notYours" : "failed";
  } catch {
    return "failed";
  }
}
