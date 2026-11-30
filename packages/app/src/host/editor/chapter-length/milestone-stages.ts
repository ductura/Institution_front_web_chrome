// FUN-PLANER-WEB-STUDENT (meduroci-planer-student): the intermediate deadlines a teacher set for a course
// work, read through work.milestones.get and shown as a sub-card of the planner. Read only; nothing of the
// planner (its numbers, its plan) goes to the server. A failed read is "unavailable", never an empty list.
import { createApi } from "../../../../../../src/client/api.ts";
import { readWorkMilestones } from "../../../../../../src/client/work-milestones.ts";
import { dayDiff } from "../../teacher/key-dates/model";
import { chapterLengthHr as t } from "./messages.hr";

export type Stage = {
  readonly id: string;
  readonly title: string;
  /** Long Croatian date, or null for a stage the teacher has not dated yet. */
  readonly date: string | null;
  /** "za N dana", "danas", "rok je prošao", or null without a date. */
  readonly when: string | null;
  readonly past: boolean;
};

export type Stages =
  | { readonly kind: "loading" }
  | { readonly kind: "empty" }
  | { readonly kind: "ready"; readonly stages: readonly Stage[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

type Row = { readonly id: string; readonly title: string; readonly dueAt: string | null };

const dateOf = (iso: string): string => new Intl.DateTimeFormat("hr-HR", { dateStyle: "long", timeZone: "Europe/Zagreb" }).format(new Date(iso));

/** Stages in the order of their dates (undated last), each set against today (Zagreb calendar day). */
export function stagesOf(rows: readonly Row[], now: number): Stages {
  if (rows.length === 0) return { kind: "empty" };
  const dated = (r: Row) => (r.dueAt === null ? Number.POSITIVE_INFINITY : Date.parse(r.dueAt));
  const stages = [...rows].sort((a, b) => dated(a) - dated(b)).map((r): Stage => {
    if (r.dueAt === null || Number.isNaN(Date.parse(r.dueAt))) return { id: r.id, title: r.title, date: null, when: null, past: false };
    const days = dayDiff(Date.parse(r.dueAt), now);
    return { id: r.id, title: r.title, date: dateOf(r.dueAt), past: days < 0, when: days < 0 ? t.milestones.passed : days === 0 ? t.milestones.today : t.milestones.inDays(days) };
  });
  return { kind: "ready", stages };
}

/** The stages of this work's document; any failure to read is "unavailable" (401: "signedOut"). */
export async function readStages(documentId: string, now: number = Date.now(), call: typeof createApi = createApi): Promise<Stages> {
  try {
    const result = await readWorkMilestones(documentId, call());
    if (!result.ok) return result.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
    return stagesOf(result.body.milestones, now);
  } catch {
    return { kind: "unavailable" };
  }
}
