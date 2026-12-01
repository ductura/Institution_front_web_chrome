// Pure rules of the teacher's milestones on one work (FUN-PLANER-WEB-RAD meduroci-rad-nastavnik).
// Rows carry the title, the description and this work's deadline, shown in Zagreb time. No network call here.
import { zagrebInstant, zagrebWall } from "@/lib/i18n/zagreb";

export type Milestone = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly dueAt: string | null;
};

export type MilestoneRow = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  /** "d. M. gggg." or null when the milestone has no deadline for this work. */
  readonly due: string | null;
  /** "gggg-mm-dd" in Zagreb, the value the date picker starts from; "" for none. */
  readonly dueDay: string;
};

export type DueError = "noDate" | "pastDue";
export type DueBuilt = { readonly ok: true; readonly dueAt: string } | { readonly ok: false; readonly error: DueError };

const pad = (n: number): string => String(n).padStart(2, "0");

export function dayOf(iso: string): string {
  const epoch = Date.parse(iso);
  if (Number.isNaN(epoch)) return "";
  const w = zagrebWall(epoch);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

export function todayZagreb(now: number = Date.now()): string {
  return dayOf(new Date(now).toISOString());
}

/** "d. M. gggg." of an instant, or null when it is not one. */
export function dueText(iso: string | null): string | null {
  if (iso === null) return null;
  const epoch = Date.parse(iso);
  if (Number.isNaN(epoch)) return null;
  const w = zagrebWall(epoch);
  return `${w.day}. ${w.month}. ${w.year}.`;
}

/** Rows in the order the server gave them; an entry without a title is not shown. */
export function rowsOf(milestones: readonly Milestone[]): MilestoneRow[] {
  return milestones
    .filter((m) => typeof m.title === "string" && m.title.trim() !== "")
    .map((m) => ({
      id: m.id,
      title: m.title.trim(),
      description: m.description.trim(),
      due: dueText(m.dueAt),
      dueDay: m.dueAt === null ? "" : dayOf(m.dueAt),
    }));
}

/** The end of the chosen Zagreb day as the instant the server takes; a day before today is refused here. */
export function buildDue(day: string, today: string): DueBuilt {
  if (day === "") return { ok: false, error: "noDate" };
  if (day < today) return { ok: false, error: "pastDue" };
  const dueAt = zagrebInstant(`${day}T23:59`);
  return dueAt === null ? { ok: false, error: "noDate" } : { ok: true, dueAt };
}

/** The list with one milestone's deadline replaced; every other row is the same object. */
export function withDue(milestones: readonly Milestone[], id: string, dueAt: string | null): Milestone[] {
  return milestones.map((m) => (m.id.toLowerCase() === id.toLowerCase() ? { ...m, dueAt } : m));
}
