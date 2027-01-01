// OC-37: after the publication the student sees, per criterion, their own self-check beside the teacher's level,
// marked where the two disagree. Both are already in the browser: the self-check is never sent anywhere, and no
// number, sum or grade comes of it. They disagree when the student thought a criterion met and the teacher did not
// give the highest level, or the student did not think it met and the teacher did.
import { summary, type CriterionStatus, type SelfCheck } from "./self-check";
import type { AssessmentSelection } from "./assessment";

export type Comparison = ReadonlyMap<string, { readonly status: CriterionStatus; readonly differs: boolean }>;

/** Nothing for a student who marked nothing: a row of "not marked" under every criterion would say nothing. */
export function compareSelf(selections: readonly AssessmentSelection[], check: SelfCheck): Comparison {
  if (check.size === 0) return new Map();
  const rows = summary(selections.map((s) => ({ id: s.id, title: s.title, levels: [] })), check);
  return new Map(rows.map(({ criterion, status }) => {
    const top = selections.find((s) => s.id === criterion.id)?.level === 2;
    const differs = status === "ispunjeno" ? !top : status !== "neoznaceno" && top;
    return [criterion.id, { status, differs }] as const;
  }));
}
