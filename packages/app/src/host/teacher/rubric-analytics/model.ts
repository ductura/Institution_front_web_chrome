// NTE-NOV-3: "Analitika rubrike", pure rules. For one assignment and one group (or the whole course) it counts, per
// criterion of the current rubric, how many submitted works the teacher marked at each level and how many are not
// marked. Levels have no points: nothing is added, averaged or turned into a grade. The weakest criterion is the one
// with the most works at the first level (the rubric's lowest, by the teacher's own label). Only criteria are
// ordered, never students: no name, no student and no work appears here (D-249, D-135). No network call.
import type { Rubric, RubricCriterion } from "../rubric/rubric-model";

export type Level = 0 | 1 | 2;
export type WorkMarks =
  /** The marks of one submitted work, against the rubric version the server names. */
  | { readonly kind: "marks"; readonly rubricVersion: number; readonly marks: readonly { readonly criterionId: string; readonly level: Level | null }[] }
  /** The marks could not be read: counted apart, never as "not marked". */
  | { readonly kind: "unread" };
export type AnalyticsWork = { readonly group: string | null; readonly marks: WorkMarks };

export type CriterionCounts = {
  readonly criterion: RubricCriterion;
  /** Works per level, in the rubric's order (index 0 is the first level). */
  readonly levels: readonly [number, number, number];
  readonly notMarked: number;
  readonly marked: number;
};
export type Analytics = {
  readonly submitted: number;
  readonly unread: number;
  /** Works marked against another rubric version: their levels are not mixed with the current criteria. */
  readonly otherVersion: number;
  readonly criteria: readonly CriterionCounts[];
  /** The criteria with the most works at the first level; empty when no work is at the first level. More than one on a tie. */
  readonly weakest: readonly CriterionCounts[];
};

/** The page's address; `group` "" is the whole course. */
export function rubricAnalyticsPath(courseId: string, assignmentId: string, group = ""): string {
  const path = `/nastavnik/moji-kolegiji/${encodeURIComponent(courseId)}/rubrika/${encodeURIComponent(assignmentId)}`;
  return group === "" ? path : `${path}?grupa=${encodeURIComponent(group)}`;
}

/** The works of one group; "" is the whole course. */
export function inGroup(works: readonly AnalyticsWork[], group: string): readonly AnalyticsWork[] {
  return group === "" ? works : works.filter((w) => w.group === group);
}

/** Group names in alphabetical order (Croatian collation); a work without a group adds none. */
export function groupNames(works: readonly AnalyticsWork[]): readonly string[] {
  const names = new Set<string>();
  for (const w of works) if (w.group !== null && w.group !== "") names.add(w.group);
  return [...names].sort((a, b) => a.localeCompare(b, "hr"));
}

export function analytics(rubric: Rubric, rubricVersion: number, works: readonly AnalyticsWork[]): Analytics {
  let unread = 0;
  let otherVersion = 0;
  const current: (readonly { readonly criterionId: string; readonly level: Level | null }[])[] = [];
  for (const w of works) {
    if (w.marks.kind === "unread") unread += 1;
    else if (w.marks.rubricVersion !== rubricVersion) otherVersion += 1;
    else current.push(w.marks.marks);
  }
  const criteria = rubric.map((criterion): CriterionCounts => {
    const levels: [number, number, number] = [0, 0, 0];
    for (const marks of current) {
      const level = marks.find((m) => m.criterionId === criterion.id)?.level ?? null;
      if (level !== null) levels[level] += 1;
    }
    const marked = levels[0] + levels[1] + levels[2];
    return { criterion, levels, marked, notMarked: current.length - marked };
  });
  const most = Math.max(0, ...criteria.map((c) => c.levels[0]));
  return { submitted: works.length, unread, otherVersion, criteria, weakest: most === 0 ? [] : criteria.filter((c) => c.levels[0] === most) };
}
