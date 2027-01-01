// OC-133, OC-8: the teacher's texts for single criteria. Apart from `assessment.ts` so that the parsing is
// loaded with the publication and not with the editor (IDE-B6).
import { readPublishedAssessment, type AssessmentRead } from "./assessment";

export type AssessmentNote = { readonly id: string; readonly title: string; readonly explanation: string; readonly notApplicable: boolean };
export type NotedAssessmentRead =
  | Exclude<AssessmentRead, { kind: "ready" }>
  | (Extract<AssessmentRead, { kind: "ready" }> & { readonly notes: readonly AssessmentNote[] });

export async function readNotedAssessment(...args: Parameters<typeof readPublishedAssessment>): Promise<NotedAssessmentRead> {
  const read = await readPublishedAssessment(...args);
  if (read.kind !== "ready") return read;
  const listed = read.written ?? [];
  if (!Array.isArray(listed) || listed.length > 12) return { kind: "unavailable" };
  const notes: AssessmentNote[] = [];
  for (const e of listed) {
    const c = read.criteria.find((x) => x.id === e?.criterionId);
    if (!c || typeof e.explanation !== "string" || typeof e.notApplicable !== "boolean" || notes.some((n) => n.id === c.id)) return { kind: "unavailable" };
    if (e.explanation.trim() !== "" || e.notApplicable) notes.push({ id: c.id, title: c.title, explanation: e.explanation.trim(), notApplicable: e.notApplicable });
  }
  // Alphabetical by criterion title (§5), like the levels.
  return { ...read, notes: notes.sort((a, b) => a.title.localeCompare(b.title, "hr")) };
}
