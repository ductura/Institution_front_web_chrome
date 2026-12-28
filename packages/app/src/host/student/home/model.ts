import type { MyAssignment, MyCourse } from "../read/assignments";
import type { WorksProgress } from "../read/progress";
import type { WorkState } from "../read/works";
import { deadlineTagOf, extensionText, nearTag, practiceOf, submittedLine, type DeadlineTag, type ExtensionNote, type Submitted } from "../courses/model";
import { cleanCode } from "../../shared/enrol-code";
import { homeText as t } from "./messages.hr";

/** The row kinds of the prototype's `kind(t, s)`, in the order of its checks. */
export type RowKind = "predano" | "obavijest" | "rad" | "zadatak";

export type TaskRow = {
  readonly id: string;
  readonly title: string;
  readonly course: string;
  readonly instructors?: string;
  readonly kind: RowKind;
  /** Active return, if any. The previous submission remains available for its receipt. */
  readonly revision?: ReturnedWork;
  /** The revision deadline (empty if none), else the extended or original assignment deadline. */
  readonly dueAt: string;
  readonly extended: boolean;
  /** The assignment's own deadline, before any extension the teacher gave this student. */
  readonly originalDueAt: string;
  /** The workType label, or the generic "Zadatak". */
  readonly typeLabel: string;
  /** P-D1: the server said `isPractice: true`; the row then carries the "Probni" badge. */
  readonly practice: boolean;
  /** NF-1 P-6: when it was submitted and whether after the deadline; absent until (and unless) the read answers. */
  readonly submitted?: Submitted | null;
  /** NF-1 P-7: the history of the extension behind `dueAt`; absent until (and unless) the read answers. */
  readonly extension?: ExtensionNote | null;
  /**
   * DIZ-ZADACI-STATUS: the work-state read did not answer, so whether the work is started or submitted is not
   * known. Such a row is never "not started", never late and never counted as submitted. Absent when known.
   */
  readonly unknown?: true;
  /** IDE-T8: the words of a started or submitted work; absent until (and unless) the read answers with a count. */
  readonly words?: number;
  /** When the student last wrote; only of a started or submitted work, and only once known. */
  readonly editedAt?: string;
  /** The teacher's comments on the work; absent while not known. */
  readonly feedback?: "none" | "read" | "new";
};

/** The extra reads of the home, by assignment id. */
export type Extras = {
  readonly submitted: ReadonlyMap<string, Submitted>;
  readonly extensions: ReadonlyMap<string, ExtensionNote>;
} | null | undefined;

/** The state of one work: the read's, and `null` where the work-state read did not answer. */
export type States = ReadonlyMap<string, WorkState> | null | undefined;

/** `predano` if submitted; `obavijest` if the notice is open; `rad` if started; else `zadatak`. */
export function kindOf(assignment: MyAssignment, states: States): RowKind {
  const state = states?.get(assignment.id);
  if (state === "submitted") return "predano";
  if (assignment.noticeFirst) return "obavijest";
  if (state === "in_progress") return "rad";
  return "zadatak";
}

/** The flat list of every visible assignment, courses in the read's order, each with its course. */
export function flatRows(courses: readonly MyCourse[], states: States, extras?: Extras, progress: WorksProgress | null = null): TaskRow[] {
  return courses.flatMap((course) =>
    course.assignments.map((assignment): TaskRow => {
      const extended = typeof assignment.extendedDueAt === "string" && assignment.extendedDueAt !== "";
      const kind = kindOf(assignment, states);
      const known = progress?.get(assignment.id);
      // A submitted work keeps its count: the row turns into "rad" again when the work is returned (withRevisions).
      const written = kind === "rad" || kind === "predano" ? known : undefined;
      return {
        ...(states === null && kind === "zadatak" ? { unknown: true as const } : {}),
        ...(written?.words === undefined ? {} : { words: written.words }),
        ...(written?.editedAt === undefined ? {} : { editedAt: written.editedAt }),
        ...(known === undefined ? {} : { feedback: known.feedback }),
        id: assignment.id, title: assignment.title, course: course.name, kind,
        ...(course.teachers?.length ? {instructors: course.teachers.map(person=>[person.givenName,person.familyName].join(" ").trim()).join(", ")} : {}),
        dueAt: extended ? (assignment.extendedDueAt as string) : assignment.dueAt, extended, originalDueAt: assignment.dueAt,
        typeLabel: assignment.workType === undefined ? t.taskFallback : t.workTypes[assignment.workType],
        practice: practiceOf(assignment),
        submitted: extras?.submitted.get(assignment.id) ?? null, extension: extras?.extensions.get(assignment.id) ?? null,
      };
    }));
}

/** The deadline as a time, or `Infinity` for one that does not parse, so such a row sorts last. */
const dueTime = (row: Pick<TaskRow, "dueAt">): number => {
  const due = Date.parse(row.dueAt);
  return Number.isNaN(due) ? Number.POSITIVE_INFINITY : due;
};

/** P-4: a deadline within this many days (or already passed) is "Uskoro". */
export const SOON_DAYS = 14;

/**
 * P-12 (E-2g): the courses without any visible assignment, all of them (not only
 * the first), in the read's order. Used when no row is visible at all.
 */
export function coursesWithoutTask(courses: readonly MyCourse[]): MyCourse[] {
  return courses.filter((course) => course.assignments.length === 0);
}

/** PAR2-A3: E-2 uses the same deadline tag as E-3. */
export { nearTag };

/** P-3 (E-2a): the row's deadline tag; the rule itself is the one function of courses/model.ts, shared with E-3 and E-4. */
export type { DeadlineTag };

export function deadlineTag(row: Pick<TaskRow, "kind" | "dueAt" | "extended" | "originalDueAt">, now: number): DeadlineTag | null {
  return deadlineTagOf({ submitted: row.kind === "predano", dueAt: row.dueAt, extended: row.extended, originalDueAt: row.originalDueAt }, now);
}

/** P-11: the one code rule (shared/enrol-code.ts), the same as on E-5 and before sending. */
export const normalizeCode = cleanCode;

/**
 * Where a row opens (R-9): an open notice the notice, a submitted work its receipt (G-7, as on Moji kolegiji;
 * the receipt leads on to the read-only work), else the work.
 */
export function rowRoute(row: Pick<TaskRow, "id" | "kind">): string {
  const id = encodeURIComponent(row.id);
  if (row.kind === "obavijest") return `/student/zadatak/${id}`;
  if (row.kind === "predano") return `/student/radni-prostor/${id}/predaja/potvrda`;
  return `/student/radni-prostor/${id}`;
}

/** The enrolment page with the code carried over (R-10), or without one. */
export function enrollRoute(code: string): string {
  const normal = normalizeCode(code);
  return normal === "" ? "/student/upis-u-kolegij" : `/student/upis-u-kolegij?kod=${encodeURIComponent(normal)}`;
}

/** NF-1 P-7: the history line of an extended, unsubmitted row, or null when the history is not known. */
export function extensionLine(row: Pick<TaskRow, "kind" | "extended" | "extension">, format: (iso: string) => string): string | null {
  if (row.kind === "predano" || !row.extended || !row.extension) return null;
  return extensionText(row.extension, format);
}

/**
 * IDE-F3-WEB-POCETNA-SLJEDECE (idea 19): a teacher's return of a work for revision, by assignment, as
 * notifications.returned-for-revision.list.get gives it (the newest return of each assignment).
 */
export type ReturnedWork = { readonly dueAt: string | null; readonly createdAt: string; /** What the teacher wrote with the return. */ readonly comment?: string };

/**
 * Why the home opens on this task, in the order the rule checks them: an open revision first, then open work whose
 * deadline has passed, then a deadline within SOON_DAYS, then a later one. A row whose state is not known never counts
 * as late, nor as an open revision ("nepoznato" when nothing else leads); a known open row whose deadline does not
 * parse leads last as "otvoreno".
 */
export type NextReason = "dorada" | "rokProsao" | "uskoro" | "kasnije" | "otvoreno" | "nepoznato";
export type NextStep = { readonly reason: NextReason; readonly row: TaskRow };

export type NextInput = {
  readonly rows: readonly TaskRow[];
  readonly now: number;
  /** null or absent while the returns are not known: no step then claims a revision. */
  readonly returns?: ReadonlyMap<string, ReturnedWork> | null;
};

const instant = (iso: string | null | undefined): number => {
  const at = iso === null || iso === undefined ? Number.NaN : Date.parse(iso);
  return Number.isNaN(at) ? Number.POSITIVE_INFINITY : at;
};

/**
 * A return is still open while the work has not been handed in after it. A submitted row counts only when
 * its submission time is known and earlier than the return; an unknown time is not guessed as open, and
 * neither is a row whose state is not known (DIZ-ZADACI-STATUS: it may have been handed in again).
 */
export function openRevision(row: Pick<TaskRow, "kind" | "submitted" | "unknown">, returned: ReturnedWork | undefined): boolean {
  if (returned === undefined || row.unknown === true) return false;
  // Keep required notices first. A missing work state also maps to "zadatak", not evidence of an open work.
  if (row.kind !== "predano") return row.kind === "rad";
  const handedIn = row.submitted?.submittedAt;
  return typeof handedIn === "string" && Date.parse(handedIn) < Date.parse(returned.createdAt);
}

/** Project fresh assignment rows once, before sorting, counting, filtering or drawing the calendar. */
export function withRevisions(rows: TaskRow[], returns: NextInput["returns"]): TaskRow[] {
  if (!returns?.size) return rows;
  return rows.map((row) => {
    const revision = returns.get(row.id.toLowerCase());
    if (!revision || !openRevision(row, revision)) return row;
    return { ...row, kind: "rad", revision, dueAt: revision.dueAt ?? "", extended: false, extension: null };
  });
}

/** The row with the smallest key; a tie keeps the read's order. */
function first<T>(items: readonly T[], key: (item: T) => number): T | null {
  let best: T | null = null;
  for (const item of items) if (best === null || key(item) < key(best)) best = item;
  return best;
}

/**
 * Idea 19, "što mi je sljedeće": the task the home opens on, from the state of the works, their deadlines
 * and the open revisions; null when there is nothing to do. Pure: the same input gives the same step.
 */
export function nextStep({ rows, now, returns }: NextInput): NextStep | null {
  const revisions = rows.flatMap((row) => {
    const returned = row.revision ?? returns?.get(row.id.toLowerCase());
    return returned !== undefined && openRevision(row, returned) ? [{ row, returned }] : [];
  });
  // The nearest revision deadline leads; one without a deadline after those with one; on a tie the older return.
  const soonestDue = first(revisions, ({ returned }) => instant(returned.dueAt));
  const revision = soonestDue === null ? null
    : first(revisions.filter(({ returned }) => instant(returned.dueAt) === instant(soonestDue.returned.dueAt)), ({ returned }) => instant(returned.createdAt));
  if (revision !== null) return { reason: "dorada", row: revision.row };
  const open = rows.filter((row) => row.kind !== "predano");
  const known = open.filter((row) => row.unknown !== true);
  // Of the passed deadlines the most recent leads: the work most likely still to be handed in late.
  const passed = first(known.filter((row) => dueTime(row) < now), (row) => -dueTime(row));
  if (passed !== null) return { reason: "rokProsao", row: passed };
  const horizon = now + SOON_DAYS * 86_400_000;
  const ahead = open.filter((row) => Number.isFinite(dueTime(row)) && dueTime(row) >= now);
  const soon = first(ahead.filter((row) => dueTime(row) <= horizon), dueTime);
  if (soon !== null) return { reason: "uskoro", row: soon };
  const later = first(ahead, dueTime);
  if (later !== null) return { reason: "kasnije", row: later };
  const unknown = open.find((row) => row.unknown === true);
  if (unknown !== undefined) return { reason: "nepoznato", row: unknown };
  const rest = open[0];
  if (rest !== undefined) return { reason: "otvoreno", row: rest };
  return null;
}
