// ADM-PRG-1: pure model of the administrator's "what waits for me" list. No fetching here.
export type PendingKind = "candidate" | "courseRequest" | "export" | "problem";

export type PendingItem = {
  readonly id: string;
  readonly kind: PendingKind;
  readonly description: string;
  /** When it started waiting (ISO), or null when the read gives no time. */
  readonly since: string | null;
  /** The existing screen that handles it. */
  readonly path: string;
};

export const PENDING_PATH: Record<PendingKind, string> = {
  candidate: "/ustanova/korisnici",
  courseRequest: "/ustanova/otvoreni-kolegiji",
  export: "/ustanova/izvoz-podataka",
  problem: "/ustanova/prijave-problema",
};

export type PendingInput = {
  /** Names of the people waiting for the mentor role (teacher-roles read); the read has no time. */
  readonly candidates: readonly { readonly personId: string; readonly name: string }[];
  /** Courses teachers opened and the administrator has not yet decided (course-openings read). */
  readonly openings: readonly { readonly courseId: string; readonly name: string; readonly openedAt: string; readonly state: string }[];
  /** Kinds without a read yet (exports, problem reports). */
  readonly other: readonly PendingItem[];
};

const WEIGHT: Record<PendingKind, number> = { candidate: 0, courseRequest: 1, export: 2, problem: 3 };

const time = (iso: string | null): number => {
  const t = iso === null ? NaN : Date.parse(iso);
  return Number.isNaN(t) ? Infinity : t;
};

/** One row per waiting item; longest waiting first, rows without a time last, then by kind and id. */
export function pendingItems(input: PendingInput): readonly PendingItem[] {
  const items: PendingItem[] = [
    ...input.candidates.map((c): PendingItem => ({ id: `candidate-${c.personId}`, kind: "candidate", description: c.name, since: null, path: PENDING_PATH.candidate })),
    ...input.openings.filter((o) => o.state === "pending").map((o): PendingItem => ({ id: `course-${o.courseId}`, kind: "courseRequest", description: o.name, since: o.openedAt, path: PENDING_PATH.courseRequest })),
    ...input.other,
  ];
  return items.sort((a, b) => time(a.since) - time(b.since) || WEIGHT[a.kind] - WEIGHT[b.kind] || a.id.localeCompare(b.id));
}

export type Age = { readonly unit: "unknown" | "now" | "hours" | "days"; readonly n: number };

/** How long something has waited: under an hour is "now", under two days is hours, then whole days. */
export function ageOf(since: string | null, now: number): Age {
  const t = since === null ? NaN : Date.parse(since);
  if (Number.isNaN(t)) return { unit: "unknown", n: 0 };
  const hours = Math.max(0, Math.floor((now - t) / 3_600_000));
  if (hours < 1) return { unit: "now", n: 0 };
  return hours < 48 ? { unit: "hours", n: hours } : { unit: "days", n: Math.floor(hours / 24) };
}

export function matchesAge(since: string | null, now: number, filter: string): boolean {
  if (!filter) return true;
  const stamp = since === null ? NaN : Date.parse(since);
  if (!Number.isFinite(stamp)) return filter === "unknown";
  const days = (now - stamp) / 86_400_000;
  return filter === "day" ? days < 1 : filter === "week" ? days >= 1 && days < 7 : filter === "older" && days >= 7;
}
