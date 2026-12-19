import { type NotificationEntry, type NotificationKind } from "@ductura/ui";

import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { WORK_EVENT_KINDS, type AnyInboxKind, type InboxItem, type InboxRead, type WorkEventKind } from "./inbox";
import { deadlineReminderLine, notificationKindText, retentionWarningLine, submissionWithdrawnText, teacherKindText, teacherLine } from "./text";

/** "loading" until the first read is in, so the panel does not say "no notifications" before it knows. */
export type NotificationsState = {
  status: "ready" | "unavailable" | "loading";
  items: readonly InboxItem[];
  /** The kinds the person muted, as the server last confirmed them. */
  muted: readonly string[];
};

export const INITIAL: NotificationsState = { status: "loading", items: [], muted: [] };

/** A read replaces the list; an unavailable read keeps the last list but says so. */
export function applyRead(state: NotificationsState, read: InboxRead): NotificationsState {
  if (read.kind === "available") return { ...state, status: "ready", items: read.items };
  return { ...state, status: "unavailable" };
}

/**
 * The inbox routes read together: newest first. A failed main read is "unavailable" as before; a failed
 * questionnaire or mentorship read keeps the lines of that kind already known, so the bell does not forget them for a hiccup.
 */
export function applyReads(state: NotificationsState, main: InboxRead, questionnaires: InboxRead, mentorship: InboxRead = { kind: "unavailable" }, workEvents: InboxRead = { kind: "unavailable" }, announcements: InboxRead = { kind: "unavailable" }, retention: InboxRead = { kind: "unavailable" }, messages: InboxRead = { kind: "unavailable" }): NotificationsState {
  if (main.kind !== "available") return { ...state, status: "unavailable" };
  const keep = (read: InboxRead, kind: AnyInboxKind) => (read.kind === "available" ? read.items : state.items.filter((n) => n.kind === kind));
  // A teacher page that is refused (a student's session) or fails keeps what is known; for a student that is nothing.
  const keepWork = workEvents.kind === "available" ? workEvents.items : state.items.filter((n) => (WORK_EVENT_KINDS as readonly string[]).includes(n.kind));
  const items = [...main.items, ...keep(questionnaires, "questionnaire_opened"), ...keep(mentorship, "mentorship_opened"), ...keepWork, ...keep(announcements, "course_announcement"), ...keep(retention, "retention_warning"), ...keep(messages, "conversation_message")]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { ...state, status: "ready", items };
}

/** The last confirmed archive of one line (or of several); the server's answer, never a guess. */
export function applyArchive(state: NotificationsState, ids: readonly string[], change: { archivedAt: string | null; snoozedUntil: string | null }): NotificationsState {
  const set = new Set(ids);
  return { ...state, items: state.items.map((n) => (set.has(n.id) ? { ...n, ...change } : n)) };
}

export const applyMuted = (state: NotificationsState, muted: readonly string[]): NotificationsState => ({ ...state, muted });

/** Optimistic mark: the item is read at once, the count follows from the items. */
export function applyMarked(state: NotificationsState, id: string, readAt: string): NotificationsState {
  return { ...state, items: state.items.map((n) => (n.id === id && n.readAt === null ? { ...n, readAt } : n)) };
}

export const unreadOf = (state: NotificationsState): number => state.items.filter((n) => n.readAt === null).length;

/** What a reminder needs of its assignment: the title and the deadline that applies (the extended one when given). */
export type Deadlines = ReadonlyMap<string, { readonly title: string; readonly dueAt: string }>;

/** Ids (lower case) of the assignments whose latest submission event is a withdrawal. */
export type WithdrawnAssignments = ReadonlySet<string>;

const day = new Intl.DateTimeFormat("hr", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric" });
/** The Zagreb day as the archive writes it ("18. 1. 2027."): no leading zero, whatever the engine pads. */
const zagrebDay = (iso: string) => {
  const p: Record<string, string> = {};
  for (const part of day.formatToParts(new Date(iso))) p[part.type] = part.value;
  return `${Number(p.day)}. ${Number(p.month)}. ${p.year}.`;
};

const clock = new Intl.DateTimeFormat("hr", { timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit" });

/** The short time under a line of today or yesterday: "u 14:05". */
export const timeOf = (iso: string): string | undefined => (Number.isNaN(Date.parse(iso)) ? undefined : `u ${clock.format(new Date(iso))}`);

/** P-2: "Rok za zadatak {naslov}: {rok}" when the assignment is known, else the plain line by kind. */
export function textOf(item: InboxItem, deadlines?: Deadlines, withdrawn?: WithdrawnAssignments, stamp: Stamp = DEFAULT_STAMP): string {
  // The line follows the latest state of the submission: a withdrawn one is not "recorded" any more.
  if (item.kind === "submission_recorded" && withdrawn?.has(item.targetId) === true) return submissionWithdrawnText;
  if (item.kind in teacherKindText) return teacherLine(item.kind as WorkEventKind, item.studentName);
  if (item.kind === "retention_warning" && typeof item.deletesAt === "string") return retentionWarningLine(zagrebDay(item.deletesAt));
  const known = item.kind === "deadline_reminder" ? deadlines?.get(item.targetId) : undefined;
  if (known === undefined || Number.isNaN(Date.parse(known.dueAt))) return notificationKindText[item.kind];
  return deadlineReminderLine.replace("{title}", known.title).replace("{due}", stamp.deadline(known.dueAt));
}

/** The panel's icon by the server's kind. */
export const kindOf: Record<AnyInboxKind, NotificationKind> = {
  assignment_version: "assignment", deadline_reminder: "deadline", comment_posted: "comment", submission_recorded: "submission", course_handover: "course",
  questionnaire_opened: "questionnaire", mentorship_opened: "mentorship",
  // NF-N-OBJAVA-WEB: an announcement of a course takes the icon of the course; the server cannot mute it (muted-kinds has no such kind), so it is not in serverKindOf.
  course_announcement: "course",
  // NF-S-ROK-BRISANJA: a retention warning is about a day, so it takes the deadline's icon; the server cannot mute it either.
  retention_warning: "deadline",
  // The bell's own kinds are fixed by @ductura/ui (not this lane): a teacher's line takes the icon of its nearest kind and keeps its own text.
  submission_received: "submission", revision_sent: "assignment", mentorship_requested: "mentorship",
  // PORUKE-WEB: a new message has the bell's own kind; the server cannot mute it in muted-kinds (a conversation is muted on its own), so it is not in serverKindOf.
  conversation_message: "message",
};

/** The bell's kinds the server's muted kinds cannot hold: the bell offers no "stop showing" for them. */
export const UNMUTABLE_KINDS: readonly NotificationKind[] = ["message"];

/** The teacher's server kinds that share a bell kind (muted together, and only for a teacher). */
export const teacherKindsOf: Partial<Record<NotificationKind, readonly WorkEventKind[]>> = {
  submission: ["submission_received"], assignment: ["revision_sent"], mentorship: ["mentorship_requested"],
};

/** The server's muted kind of each of the bell's kinds (the bell's "assignment" is the server's assignment_version). */
export const serverKindOf: Record<Exclude<NotificationKind, "message">, AnyInboxKind> = {
  assignment: "assignment_version", deadline: "deadline_reminder", comment: "comment_posted", submission: "submission_recorded", course: "course_handover",
  questionnaire: "questionnaire_opened", mentorship: "mentorship_opened",
};

/** The bell's lines: Croatian text by kind, Zagreb time, and the route of each entry. */
export function entriesOf(state: NotificationsState, hrefOf: (item: InboxItem) => string, deadlines?: Deadlines, withdrawn?: WithdrawnAssignments, stamp: Stamp = DEFAULT_STAMP): NotificationEntry[] {
  return state.items.map((n) => ({
    id: n.id,
    text: textOf(n, deadlines, withdrawn, stamp),
    when: stamp.dateTime(n.createdAt),
    read: n.readAt !== null,
    href: hrefOf(n),
    kind: kindOf[n.kind],
    archivable: n.archivable,
    at: n.createdAt,
    time: timeOf(n.createdAt),
    due: n.kind === "deadline_reminder" ? deadlines?.get(n.targetId)?.dueAt : undefined,
  }));
}
