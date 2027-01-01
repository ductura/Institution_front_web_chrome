// NF-N-OBRAZ-STUD-WEB: the student's read of the published assessment of a regular assignment's work, through the
// contract only (student.assessment-publication.get). The student sees what the teacher published, with the
// levels and the criteria of that publication's rubric version (§5.5). Before a publication there is no level at
// all: "empty" is a state of its own, never an empty or invented level. Refusals are never an empty answer.
import type { createApi } from "@/client/api";

import { defaultExerciseCriteria, type ExerciseCriterion, type ExerciseLevel, type ExerciseRubricDefaults } from "../../exercise-rubric/publication";

type Api = ReturnType<typeof createApi>;

export type AssessmentSelection = {
  readonly id: string; readonly level: ExerciseLevel; readonly title: string; readonly label: string; readonly descriptor: string;
};
export type AssessmentNote = { readonly id: string; readonly title: string; readonly explanation: string; readonly notApplicable: boolean };
export type AssessmentRead =
  | { readonly kind: "empty" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" }
  | {
    readonly kind: "ready"; readonly publishedAt: string; readonly corrected: boolean; readonly rubricVersion: number;
    readonly selections: readonly AssessmentSelection[]; readonly feedback: string | null;
    /** OC-133, OC-8: what the teacher wrote for single criteria, alphabetical. */
    readonly notes: readonly AssessmentNote[];
  };

const LEVELS: readonly ExerciseLevel[] = [0, 1, 2];

/** Criteria of the publication: version 0 carries the built-in ones (null in the answer), any other version its own list. */
function criteriaOf(version: number, listed: readonly ExerciseCriterion[] | null, defaults: ExerciseRubricDefaults): readonly ExerciseCriterion[] | null {
  if (!Number.isInteger(version) || version < 0) return null;
  if (version === 0) return listed === null ? defaultExerciseCriteria(defaults) : null;
  if (!Array.isArray(listed) || listed.length === 0 || listed.length > 12) return null;
  const sound = listed.every((c) => typeof c?.id === "string" && typeof c.title === "string" && c.title.trim() !== ""
    && Array.isArray(c.levels) && c.levels.length === 3 && c.levels.every((l: { label: unknown; descriptor: unknown }) => typeof l?.label === "string" && typeof l.descriptor === "string"));
  return sound && new Set(listed.map((c) => c.id)).size === listed.length ? listed : null;
}

/** Alphabetical by criterion title (§5: lists are alphabetical, never ranked by the work). */
const byTitle = (a: { readonly title: string }, b: { readonly title: string }) => a.title.localeCompare(b.title, "hr");

export async function readPublishedAssessment(call: Api, documentId: string, defaults: ExerciseRubricDefaults): Promise<AssessmentRead> {
  let r;
  try {
    r = await call("student.assessment-publication.get", { params: { documentId }, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (!r.ok) {
    if (r.status === 401 || r.code === "unauthorized" || r.code === "session_expired") return { kind: "signedOut" };
    return r.status === 404 || r.code === "not_found" ? { kind: "notFound" } : { kind: "unavailable" };
  }
  const p = r.body.publication;
  if (p === null) return { kind: "empty" };
  const listed = p?.criterionExplanations ?? [];
  const bad = !p || !Array.isArray(p.selectedLevels) || p.selectedLevels.length > 12
    || (p.feedback !== null && typeof p.feedback !== "string") || !Number.isFinite(Date.parse(p.publishedAt))
    || !Array.isArray(listed) || listed.length > 12
    || (p.selectedLevels.length === 0 && listed.length === 0 && (p.feedback === null || p.feedback === ""));
  if (bad) return { kind: "unavailable" };
  const criteria = criteriaOf(p.rubricVersion, p.criteria, defaults);
  if (criteria === null) return { kind: "unavailable" };
  const seen = new Set<string>();
  const selections: AssessmentSelection[] = [];
  for (const s of p.selectedLevels) {
    const c = criteria.find((x) => x.id === s?.criterionId);
    const level = c?.levels[s.level];
    if (!c || !level || seen.has(c.id) || !LEVELS.includes(s.level)) return { kind: "unavailable" };
    seen.add(c.id);
    selections.push({ id: c.id, level: s.level, title: c.title, label: level.label, descriptor: level.descriptor });
  }
  const notes: AssessmentNote[] = [];
  for (const e of listed) {
    const c = criteria.find((x) => x.id === e?.criterionId);
    if (!c || typeof e.explanation !== "string" || typeof e.notApplicable !== "boolean" || notes.some((n) => n.id === c.id)) return { kind: "unavailable" };
    if (e.explanation.trim() !== "" || e.notApplicable) notes.push({ id: c.id, title: c.title, explanation: e.explanation.trim(), notApplicable: e.notApplicable });
  }
  return { kind: "ready", publishedAt: p.publishedAt, corrected: p.replaces !== null, rubricVersion: p.rubricVersion, selections: selections.sort(byTitle), notes: notes.sort(byTitle), feedback: p.feedback === "" ? null : p.feedback };
}
