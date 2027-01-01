// EF-101: the planned, draft, submission and defence dates of one work in one list, ordered by time. Built
// only from what existing routes already answer; nothing is computed or stored.
import type { StudentMilestone } from "../../../../../../src/client/milestone-submit";

export type DateKind = "plan" | "draft" | "submission" | "defence";
export type DateEntry = {
  readonly key: string;
  readonly at: string;
  readonly kind: DateKind;
  readonly label: "stageDue" | "stageSent" | "workDue" | "workSent" | "defence";
  /** The stage's title, where the date belongs to a stage. */
  readonly title?: string;
};

export type WorkDates = { readonly dueAt: string; readonly submittedAt: string | null };

export function dateEntries(
  milestones: readonly StudentMilestone[],
  work: WorkDates | null,
  defenseAt: string | null,
): readonly DateEntry[] {
  const all: DateEntry[] = [];
  const add = (key: string, at: string | null, kind: DateKind, label: DateEntry["label"], title?: string) => {
    if (at !== null && !Number.isNaN(Date.parse(at))) all.push({ key, at, kind, label, title });
  };
  for (const stage of milestones) {
    // A returned stage is due again on its new date.
    const due = stage.state === "revision_requested" ? (stage.revisionDueAt ?? stage.dueAt) : stage.dueAt;
    add(`plan:${stage.id}`, due, "plan", "stageDue", stage.title);
    add(`draft:${stage.id}`, stage.submittedAt, "draft", "stageSent", stage.title);
  }
  if (work !== null) {
    add("work-due", work.dueAt, "submission", "workDue");
    add("work-sent", work.submittedAt, "submission", "workSent");
  }
  add("defence", defenseAt, "defence", "defence");
  return all.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
