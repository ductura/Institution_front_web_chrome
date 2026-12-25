import type { MyAssignment, MyCourse } from "../read/assignments";
import type { WorkWords } from "../read/progress";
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
  /** IDE-T8: the words of a started work; absent until (and unless) the read answers with a count. */
  readonly words?: number;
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
export function flatRows(courses: readonly MyCourse[], states: States, extras?: Extras, words: WorkWords | null = null): TaskRow[] {
  return courses.flatMap((course) =>
    course.assignments.map((assignment): TaskRow => {
      const extended = typeof assignment.extendedDueAt === "string" && assignment.extendedDueAt !== "";
      const kind = kindOf(assignment, states);
      const written = kind === "rad" ? words?.get(assignment.id) : undefined;
      return {
        ...(states === null && kind === "zadatak" ? { unknown: true as const } : {}),
        ...(written === undefined ? {} : { words: written }),
        id: assignment.id, title: assignment.title, course: course.name, kind,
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

/**
 * P-4: the "nastavak rada" card is the started, unsubmitted work whose notice is
 * acknowledged and whose deadline is nearest (INVENTAR wins over the HTML's
 * fallback without the notice). Rows of kind `rad` are exactly those, since
 * `obavijest` is checked first. A tie keeps the read's order.
 */
export function continueRow(rows: readonly TaskRow[]): TaskRow | null {
  let best: TaskRow | null = null;
  for (const row of rows) {
    if (row.kind === "rad" && (best === null || dueTime(row) < dueTime(best))) best = row;
  }
  return best;
}

/** P-4: the order of the list; "rok" is the default, "kolegij" the read's own order. */
export type Order = "rok" | "kolegij";
export const ORDERS: readonly Order[] = ["rok", "kolegij"];

/** P-4: a deadline within this many days (or already passed) is "Uskoro". */
export const SOON_DAYS = 14;

export type SectionKey = "prosao" | "uskoro" | "kasnije" | "predano";
export type Section = { readonly key: SectionKey; readonly rows: readonly TaskRow[] };

/**
 * P-4 (E-2d, E-2e): the list by deadline, nearest first, in "Rok prošao" (DIZ-ROK-PROSAO: open work whose
 * deadline has passed, a group of its own the desk folds), "Uskoro" (up to SOON_DAYS ahead), "Kasnije" and
 * "Predano" (submitted rows at the bottom). Empty sections are left out; a stable sort keeps the read's order
 * for equal deadlines. Order "kolegij" is one section of the rows as read, so the list is only reordered
 * when the student does not ask for the old order.
 */
export function sections(rows: readonly TaskRow[], now: number, order: Order = "rok"): Section[] {
  if (order === "kolegij") return rows.length === 0 ? [] : [{ key: "uskoro", rows }];
  const byDue = (a: TaskRow, b: TaskRow) => (dueTime(a) === dueTime(b) ? 0 : dueTime(a) < dueTime(b) ? -1 : 1);
  const open = rows.filter((row) => row.kind !== "predano").sort(byDue);
  const horizon = now + SOON_DAYS * 86_400_000;
  const groups: Section[] = [
    // DIZ-ZADACI-STATUS: a row whose state is not known is never put among the passed ones; it stays in "Uskoro".
    { key: "prosao", rows: open.filter((row) => dueTime(row) < now && row.unknown !== true) },
    { key: "uskoro", rows: open.filter((row) => (dueTime(row) < now && row.unknown === true) || (dueTime(row) >= now && dueTime(row) <= horizon)) },
    { key: "kasnije", rows: open.filter((row) => dueTime(row) > horizon) },
    { key: "predano", rows: rows.filter((row) => row.kind === "predano").sort(byDue) },
  ];
  return groups.filter((group) => group.rows.length > 0);
}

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

/** The button label of a row (btn()): "Otvori rad", "Pročitaj upute" or "Otvori zadatak". */
export function rowAction(kind: RowKind, unknown = false, revision?: ReturnedWork): { label: string; primary: boolean } {
  // DIZ-ZADACI-SREDINA: the button says what the state allows; an unknown state promises neither "Nastavi" nor "Potvrda".
  if (unknown && (kind === "rad" || kind === "predano")) return { label: t.openTask, primary: true };
  if (kind === "rad" && revision) return { label: t.next.revise, primary: true };
  if (kind === "predano") return { label: t.receipt, primary: false };
  if (kind === "obavijest") return { label: t.readNotice, primary: false };
  return { label: kind === "rad" ? t.resume : t.openTask, primary: true };
}

/**
 * DIZ-ZADACI-SREDINA: "Sljedeći rok", the open row with the nearest deadline still ahead. A passed deadline
 * (unknown state or not) never leads, and neither does a submitted row.
 */
export function nextDeadline(rows: readonly TaskRow[], now: number): TaskRow | null {
  let best: TaskRow | null = null;
  for (const row of rows) {
    if (row.kind === "predano" || !Number.isFinite(dueTime(row)) || dueTime(row) < now) continue;
    if (best === null || dueTime(row) < dueTime(best)) best = row;
  }
  return best;
}

/** NF-1 P-6: "Predano {vrijeme}" or "Predano {vrijeme}, nakon roka"; plain "Predano" while no time is known. */
export function submittedText(row: Pick<TaskRow, "submitted">, format: (iso: string) => string): string {
  return submittedLine(row.submitted, format);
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
export type ReturnedWork = { readonly dueAt: string | null; readonly createdAt: string };

/** An unread line of the student's bell, as much of it as the home needs (shell/notifications/inbox.ts). */
export type UnreadNotice = {
  readonly route: string;
  readonly createdAt: string;
};

/**
 * Why the home leads with this step, in the order the rule checks them: an open revision first, then open
 * work whose deadline has passed, then a deadline within SOON_DAYS, then unread notifications, then a later
 * deadline. A row whose state is not known never counts as late, nor as an open revision ("nepoznato" when nothing
 * else leads); a known open row whose deadline does not parse leads last as "otvoreno".
 */
export type NextReason = "dorada" | "rokProsao" | "uskoro" | "obavijesti" | "kasnije" | "otvoreno" | "nepoznato" | "svePredano" | "nema";

export type NextStep = {
  readonly reason: NextReason;
  /** The assignment the step is about; null for notifications and for the two states without one. */
  readonly row: TaskRow | null;
  /** Where the one action leads, relative to the app's base; null when there is nothing to do. */
  readonly route: string | null;
  /** The action's label; null when there is nothing to do. */
  readonly label: string | null;
  /** The deadline the step is under: the revision's for "dorada", else the row's. */
  readonly dueAt: string | null;
  /** For "obavijesti": how many unread lines there are. */
  readonly count?: number;
};

export type NextInput = {
  readonly rows: readonly TaskRow[];
  readonly now: number;
  /** null or absent while the returns are not known: no step then claims a revision. */
  readonly returns?: ReadonlyMap<string, ReturnedWork> | null;
  /** null or absent while the bell is not known: no step then claims notifications. */
  readonly unread?: readonly UnreadNotice[] | null;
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

const rowStep = (reason: NextReason, row: TaskRow): NextStep =>
  ({ reason, row, route: rowRoute(row), label: rowAction(row.kind, row.unknown === true).label, dueAt: row.dueAt });

/**
 * Idea 19, "što mi je sljedeće": the one main action of the home, from the state of the works, their
 * deadlines, the open revisions and the unread notifications. Pure: the same input gives the same step.
 */
export function nextStep({ rows, now, returns, unread }: NextInput): NextStep {
  const revisions = rows.flatMap((row) => {
    const returned = row.revision ?? returns?.get(row.id.toLowerCase());
    return returned !== undefined && openRevision(row, returned) ? [{ row, returned }] : [];
  });
  // The nearest revision deadline leads; one without a deadline after those with one; on a tie the older return.
  const soonestDue = first(revisions, ({ returned }) => instant(returned.dueAt));
  const revision = soonestDue === null ? null
    : first(revisions.filter(({ returned }) => instant(returned.dueAt) === instant(soonestDue.returned.dueAt)), ({ returned }) => instant(returned.createdAt));
  if (revision !== null) {
    const { row, returned } = revision;
    return { reason: "dorada", row, route: `/student/radni-prostor/${encodeURIComponent(row.id)}`, label: t.next.revise, dueAt: returned.dueAt };
  }
  const open = rows.filter((row) => row.kind !== "predano");
  const known = open.filter((row) => row.unknown !== true);
  // Of the passed deadlines the most recent leads: the work most likely still to be handed in late.
  const passed = first(known.filter((row) => dueTime(row) < now), (row) => -dueTime(row));
  if (passed !== null) return rowStep("rokProsao", passed);
  const horizon = now + SOON_DAYS * 86_400_000;
  const ahead = open.filter((row) => Number.isFinite(dueTime(row)) && dueTime(row) >= now);
  const soon = first(ahead.filter((row) => dueTime(row) <= horizon), dueTime);
  if (soon !== null) return rowStep("uskoro", soon);
  const lines = unread ?? [];
  if (lines.length > 0) {
    const newest = first(lines, (line) => -instant(line.createdAt)) ?? lines[0]!;
    return { reason: "obavijesti", row: null, route: newest.route, label: t.next.notifications, dueAt: null, count: lines.length };
  }
  const later = first(ahead, dueTime);
  if (later !== null) return rowStep("kasnije", later);
  const unknown = open.find((row) => row.unknown === true);
  if (unknown !== undefined) return rowStep("nepoznato", unknown);
  const rest = open[0];
  if (rest !== undefined) return rowStep("otvoreno", rest);
  return { reason: rows.length > 0 ? "svePredano" : "nema", row: null, route: null, label: null, dueAt: null };
}
