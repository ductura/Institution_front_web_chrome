// NF-N-SKUPNO-WEB: pure rules of the selection and of the bulk dialog. No network call, no clock, no randomness.
import { zagrebInstant } from "../../../../../../../src/lib/i18n/zagreb";
import { COMMENT_MAX, SKUPNO_MAX, type ItemResult, type SkupnoOp, type SkupnoOutcome, type SkupnoReason, type SkupnoRequest } from "./contract";
import { skupnoMessages as text } from "./messages.hr";

/** One person of the list: the key the selection holds, and what each action needs of them. */
export type Subject = {
  /** The key of the selection (the student's id). */
  readonly key: string;
  readonly name: string;
  /** For "extend": null when the student has no such assignment. */
  readonly studentId: string | null;
  /** For "return" and "publish": null while the server names no work. */
  readonly documentId: string | null;
  /** A known unsubmitted work is null. A missing version never authorizes a return or a publication. */
  readonly submissionRevision?: number | null | undefined;
};

export type Selection = ReadonlySet<string>;
/** ARH-C1: the actions that hold for the submission the teacher was shown. */
export const bySubmission = (op: SkupnoOp): boolean => op !== "extend";

export const EMPTY: Selection = new Set();

export function toggle(selection: Selection, key: string): Selection {
  const next = new Set(selection);
  if (next.has(key)) next.delete(key); else next.add(key);
  return next;
}

export const selectAll = (subjects: readonly Subject[]): Selection => new Set(subjects.map((s) => s.key));

/** Only what is still listed stays selected (a filter or a reread must not leave a hidden choice behind). */
export function pruneTo(selection: Selection, subjects: readonly Subject[]): Selection {
  const listed = new Set(subjects.map((s) => s.key));
  const next = [...selection].filter((key) => listed.has(key));
  return next.length === selection.size ? selection : new Set(next);
}

export const allSelected = (selection: Selection, subjects: readonly Subject[]): boolean =>
  subjects.length > 0 && subjects.every((s) => selection.has(s.key));

/** The chosen people, alphabetical (PRODUCT §5: lists are alphabetical), whatever order they were ticked in. */
export function chosen(selection: Selection, subjects: readonly Subject[]): readonly Subject[] {
  return subjects.filter((s) => selection.has(s.key)).sort((a, b) => a.name.localeCompare(b.name, "hr") || a.key.localeCompare(b.key));
}

/** The id an action sends for a person, or null when it cannot be sent for them. */
export const idFor = (op: SkupnoOp, subject: Subject): string | null => (op === "extend" ? subject.studentId : subject.documentId);

export type Plan = {
  /** Who is sent, with the id sent, in the order sent. */
  readonly sent: readonly { readonly subject: Subject; readonly id: string }[];
  /** Who is not sent because the action has nothing to act on for them. */
  readonly left: readonly Subject[];
};

export function planOf(op: SkupnoOp, people: readonly Subject[]): Plan {
  const sent: { subject: Subject; id: string }[] = [];
  const left: Subject[] = [];
  const seen = new Set<string>();
  for (const subject of people) {
    const id = idFor(op, subject);
    if (id === null || seen.has(id)) left.push(subject);
    else { seen.add(id); sent.push({ subject, id }); }
  }
  return { sent, left };
}

export type Draft = {
  readonly due: string;
  readonly reasonId: string;
  readonly comment: string;
  readonly revisionDue: string;
};
export const EMPTY_DRAFT: Draft = { due: "", reasonId: "", comment: "", revisionDue: "" };

/** The request the dialog would send, or null when something is missing or too long or too many. */
export function requestOf(
  op: SkupnoOp, assignmentId: string, requestKey: string, plan: Plan, draft: Draft, expectedSubmissionIds?: readonly (string | null)[],
): SkupnoRequest | null {
  const ids = plan.sent.map((p) => p.id);
  if (ids.length === 0 || ids.length > SKUPNO_MAX) return null;
  const base = { assignmentId, requestKey, ids } as const;
  if (op === "extend") {
    const dueAt = zagrebInstant(draft.due);
    if (dueAt === null || !["justified", "technical", "agreement"].includes(draft.reasonId)) return null;
    return { op, ...base, dueAt, reasonId: draft.reasonId as SkupnoReason };
  }
  if (!expectedSubmissionIds || expectedSubmissionIds.length !== ids.length || plan.sent.some(({ subject }, index) =>
    subject.submissionRevision === undefined || (subject.submissionRevision === null) !== (expectedSubmissionIds[index] === null))) return null;
  if (op === "publish") return { op, ...base, expectedSubmissionIds };
  const comment = draft.comment.trim();
  const revisionDueAt = zagrebInstant(draft.revisionDue);
  if (comment.length < 1 || comment.length > COMMENT_MAX || revisionDueAt === null) return null;
  return { op, ...base, expectedSubmissionIds, comment, revisionDueAt };
}

/** One line per person the server answered about, alphabetical: name and what became of them. */
export function resultLines(op: SkupnoOp, plan: Plan, items: readonly ItemResult[]): readonly string[] {
  const byId = new Map(items.map((item) => [item.id.toLowerCase(), item]));
  return plan.sent
    .map(({ subject, id }) => ({ subject, item: byId.get(id.toLowerCase()) }))
    .sort((a, b) => a.subject.name.localeCompare(b.subject.name, "hr"))
    .map(({ subject, item }) => text.resultLine(
      subject.name,
      item === undefined ? text.unknown : item.outcome === "done" ? text.doneLine(op, item.published) : text.skippedLine(item.reason),
    ));
}

export const counts = (items: readonly ItemResult[]): { done: number; skipped: number } => ({
  done: items.filter((i) => i.outcome === "done").length,
  skipped: items.filter((i) => i.outcome === "skipped").length,
});

/**
 * The selection after an answer: only those the server answered about leave it (B-6). Nothing leaves on an error
 * or an answer that proves nothing, so the teacher can send again.
 */
export function afterOutcome(selection: Selection, plan: Plan, outcome: SkupnoOutcome): Selection {
  if (outcome.kind !== "odgovor") return selection;
  const answered = new Set(outcome.items.map((i) => i.id.toLowerCase()));
  const next = new Set(selection);
  for (const { subject, id } of plan.sent) if (answered.has(id.toLowerCase())) next.delete(subject.key);
  return next;
}

/** What the dialog says to an answer that is not a list of results. */
export function failureText(outcome: Exclude<SkupnoOutcome, { kind: "odgovor" }>): string {
  if (outcome.kind === "nepoznato") return text.unknown;
  if (outcome.kind === "session-expired") return text.unknown;
  return outcome.code === "invalid" ? text.invalid : outcome.code === "conflict" ? text.conflict : text.notFound;
}
