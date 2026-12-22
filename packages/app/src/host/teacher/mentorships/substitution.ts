// NF-A-MENTOR-ZAMJENA-WEB: the mentor's temporary substitute. mentorship.substitutions.get lists what the signed-in
// person has a part in (as the mentor, the substitute or the student); mentorship.substitution.post proposes a substitute
// for a period, mentorship.substitution-end.post ends one. An administrator confirms (not on this page). Every answer is
// parsed whole: a row that does not fit the contract makes the read "unavailable", never a shorter list (B-6).
// Only a 201 / 200 counts as done; every other answer says what the server said, a broken connection says it is not known.

import { zagrebInstant, zagrebWall } from "../../../../../../src/lib/i18n/zagreb";

export const SUBSTITUTION_STATES = ["pending", "scheduled", "active", "expired", "declined", "ended"] as const;
export type SubstitutionState = (typeof SUBSTITUTION_STATES)[number];
export type SubstitutionPart = "mentor" | "substitute" | "student" | "admin";
const PARTS: readonly SubstitutionPart[] = ["mentor", "substitute", "student", "admin"];
const WORK_TYPES = ["bachelor_thesis", "master_thesis", "specialist_thesis", "doctoral_thesis"] as const;
export type SubstitutionWorkType = (typeof WORK_TYPES)[number];

export type SubstitutionName = { readonly givenName: string; readonly familyName: string } | null;
export type Substitution = {
  readonly substitutionId: string;
  readonly part: SubstitutionPart;
  readonly mentorshipId: string;
  /** Null for the administrator and for a proposal not yet confirmed as seen by the substitute (§3: no work for the administrator). */
  readonly assignmentId: string | null;
  readonly workType: SubstitutionWorkType;
  readonly mentorName: SubstitutionName;
  readonly substituteId: string;
  readonly substituteName: SubstitutionName;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly status: SubstitutionState;
};

export type SubstitutionCall = (
  id: "mentorship.substitutions.get" | "mentorship.substitution.post" | "mentorship.substitution-end.post",
  input: { params: { mentorshipId: string } | { substitutionId: string } | undefined; query: undefined; body: unknown },
) => Promise<{ ok: true; status: number; body: unknown } | { ok: false; status: number; code: string }>;

export type SubstitutionsRead =
  | { kind: "ready"; items: readonly Substitution[] }
  | { kind: "signedOut" }
  | { kind: "unavailable" };

export type ProposeOutcome =
  | { kind: "proposed"; substitutionId: string }
  | { kind: "signedOut" }
  | { kind: "notFound" }
  | { kind: "overlap" }
  | { kind: "invalid" }
  | { kind: "unknown" };

export type EndOutcome =
  | { kind: "ended" }
  | { kind: "signedOut" }
  | { kind: "notFound" }
  | { kind: "over" }
  | { kind: "unknown" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const none = { query: undefined } as const;
const DAY_MS = 86_400_000;
/** The server's longest period and furthest start (366 days). */
export const SUBSTITUTION_MAX_DAYS = 366;

const nameOf = (v: unknown): SubstitutionName | undefined => {
  if (v === null) return null;
  return isRecord(v) && typeof v.givenName === "string" && typeof v.familyName === "string" ? { givenName: v.givenName, familyName: v.familyName } : undefined;
};
const instant = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));

function parseRow(v: unknown): Substitution | null {
  if (!isRecord(v)) return null;
  const mentorName = nameOf(v.mentorName);
  const substituteName = nameOf(v.substituteName);
  if (typeof v.substitutionId !== "string" || !UUID.test(v.substitutionId) || typeof v.mentorshipId !== "string" || !UUID.test(v.mentorshipId)) return null;
  if (typeof v.substituteId !== "string" || !UUID.test(v.substituteId) || mentorName === undefined || substituteName === undefined) return null;
  if (!PARTS.includes(v.part as SubstitutionPart) || !(WORK_TYPES as readonly unknown[]).includes(v.workType)) return null;
  if (!(SUBSTITUTION_STATES as readonly unknown[]).includes(v.status) || !instant(v.startsAt) || !instant(v.endsAt)) return null;
  if (v.assignmentId !== null && v.assignmentId !== undefined && (typeof v.assignmentId !== "string" || !UUID.test(v.assignmentId))) return null;
  return {
    substitutionId: v.substitutionId, part: v.part as SubstitutionPart, mentorshipId: v.mentorshipId,
    assignmentId: typeof v.assignmentId === "string" ? v.assignmentId : null, workType: v.workType as SubstitutionWorkType,
    mentorName, substituteId: v.substituteId, substituteName, startsAt: v.startsAt, endsAt: v.endsAt, status: v.status as SubstitutionState,
  };
}

/** mentorship.substitutions.get. Never throws. */
export async function readSubstitutions(call: SubstitutionCall): Promise<SubstitutionsRead> {
  try {
    const result = await call("mentorship.substitutions.get", { params: undefined, ...none, body: undefined });
    if (!result.ok) return result.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
    if (result.status !== 200 || !isRecord(result.body) || !Array.isArray(result.body.substitutions)) return { kind: "unavailable" };
    const rows = (result.body.substitutions as unknown[]).map(parseRow);
    if (rows.some((row) => row === null)) return { kind: "unavailable" };
    return { kind: "ready", items: rows as Substitution[] };
  } catch {
    return { kind: "unavailable" };
  }
}

export type PeriodInput = { readonly substituteId: string; readonly from: string; readonly to: string };
export type PeriodCheck =
  | { ok: true; body: { substituteId: string; startsAt: string; endsAt: string } }
  | { ok: false; problem: "substitute" | "period" | "tooLong" };

/** Midnight in Zagreb at the start of a chosen day ("2027-02-01"), wherever the device is; null when it is not a day. */
const dayStart = (day: string): string | null => zagrebInstant(`${day}T00:00`);
const dayAfter = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);

/**
 * The period as the server takes it: from the start of the first day (included) to the start of the day after the last
 * (excluded), so both days chosen on the page are days of the substitution. The server decides the rest (past, too far ahead).
 */
export function periodBody(input: PeriodInput): PeriodCheck {
  if (!UUID.test(input.substituteId.trim())) return { ok: false, problem: "substitute" };
  const startsAt = dayStart(input.from);
  if (startsAt === null || dayStart(input.to) === null || input.to < input.from) return { ok: false, problem: "period" };
  const endsAt = dayStart(dayAfter(input.to));
  if (endsAt === null) return { ok: false, problem: "period" };
  // Rounded: a period over a clock change is an hour shorter or longer than its days.
  if (Math.round((Date.parse(endsAt) - Date.parse(startsAt)) / DAY_MS) > SUBSTITUTION_MAX_DAYS) return { ok: false, problem: "tooLong" };
  return { ok: true, body: { substituteId: input.substituteId.trim().toLowerCase(), startsAt, endsAt } };
}

/** mentorship.substitution.post. Never throws. */
export async function proposeSubstitution(call: SubstitutionCall, mentorshipId: string, body: { substituteId: string; startsAt: string; endsAt: string }): Promise<ProposeOutcome> {
  if (!UUID.test(mentorshipId)) return { kind: "notFound" };
  try {
    const result = await call("mentorship.substitution.post", { params: { mentorshipId }, ...none, body });
    if (result.ok) {
      return result.status === 201 && isRecord(result.body) && typeof result.body.substitutionId === "string" && UUID.test(result.body.substitutionId)
        && result.body.status === "pending" ? { kind: "proposed", substitutionId: result.body.substitutionId } : { kind: "unknown" };
    }
    if (result.status === 401) return { kind: "signedOut" };
    if (result.status === 404) return { kind: "notFound" };
    if (result.status === 409) return { kind: "overlap" };
    if (result.status === 400 || result.status === 422) return { kind: "invalid" };
    return { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

/** mentorship.substitution-end.post. Never throws. */
export async function endSubstitution(call: SubstitutionCall, substitutionId: string): Promise<EndOutcome> {
  if (!UUID.test(substitutionId)) return { kind: "notFound" };
  try {
    const result = await call("mentorship.substitution-end.post", { params: { substitutionId }, ...none, body: undefined });
    if (result.ok) return result.status === 200 && isRecord(result.body) && result.body.status === "ended" ? { kind: "ended" } : { kind: "unknown" };
    if (result.status === 401) return { kind: "signedOut" };
    if (result.status === 404) return { kind: "notFound" };
    if (result.status === 409) return { kind: "over" };
    return { kind: "unknown" };
  } catch {
    return { kind: "unknown" };
  }
}

/** A substitution can still be ended while it is not over. */
export const canEnd = (item: Pick<Substitution, "status">): boolean => item.status === "pending" || item.status === "scheduled" || item.status === "active";

/** Newest start first; the id breaks a tie so the order never depends on the server's. */
function byStart(a: Substitution, b: Substitution): number {
  return Date.parse(b.startsAt) - Date.parse(a.startsAt) || a.substitutionId.localeCompare(b.substitutionId);
}
export const asMentor = (items: readonly Substitution[]): Substitution[] => items.filter((i) => i.part === "mentor").sort(byStart);
/** The works the signed-in teacher substitutes: only a confirmed one has a work to open (the server leaves a pending proposal out for the substitute). */
export const asSubstitute = (items: readonly Substitution[]): Substitution[] => items.filter((i) => i.part === "substitute").sort(byStart);
export const asStudent = (items: readonly Substitution[]): Substitution[] => items.filter((i) => i.part === "student" && i.status !== "declined").sort(byStart);

/** "Ana Horvat"; null while the server gives no name (never a stand-in name made up here). */
export function fullName(name: SubstitutionName): string | null {
  if (name === null) return null;
  const text = `${name.givenName} ${name.familyName}`.trim();
  return text === "" ? null : text;
}

const dayOf = (epochMs: number): string => {
  const at = zagrebWall(epochMs);
  return `${at.day}. ${at.month}. ${at.year}.`;
};
/** "1. 2. 2027. – 28. 2. 2027.": the end is excluded on the wire, so the last day shown is the day before it. */
export function periodText(startsAt: string, endsAt: string): string {
  const start = Date.parse(startsAt);
  const end = Date.parse(endsAt) - 1;
  return Number.isNaN(start) || Number.isNaN(end) ? "" : `${dayOf(start)} – ${dayOf(Math.max(start, end))}`;
}
