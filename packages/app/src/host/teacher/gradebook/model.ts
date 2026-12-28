export type Entry = {
  assignmentId: string; assignmentTitle: string | null; documentId: string;
  givenName: string | null; familyName: string | null; groupName: string | null;
  published: boolean; grade: string; points: {value: number; max: number} | null;
};
function isText(value: unknown): value is string { return typeof value === "string" && value.trim() !== ""; }
function valid(value: unknown): value is Entry {
  if (!value || typeof value !== "object") return false;
  const r = value as Entry;
  return isText(r.assignmentId) && isText(r.documentId) && ![".", ".."].includes(r.documentId)
    && (r.assignmentTitle === null || isText(r.assignmentTitle)) && (r.groupName === null || isText(r.groupName))
    && ((r.givenName === null && r.familyName === null) || (isText(r.givenName) && isText(r.familyName)))
    && typeof r.published === "boolean" && ["1","2","3","4","5","pass","fail"].includes(r.grade)
    && (r.points === null || (!!r.points && Number.isFinite(r.points.value) && Number.isFinite(r.points.max)
      && r.points.value >= 0 && r.points.value <= r.points.max && r.points.max > 0 && r.points.max <= 1000));
}
export function book(value: unknown) {
  const r = value as {official: unknown; anonymousAssignmentIds: unknown; grades: unknown};
  if (!r || r.official !== false || !Array.isArray(r.anonymousAssignmentIds) || !r.anonymousAssignmentIds.every(isText)
    || !Array.isArray(r.grades) || !r.grades.every(valid)) throw new Error("gradebook");
  const hidden = new Set(r.anonymousAssignmentIds);
  return { rows: r.grades.filter((row: Entry) => !hidden.has(row.assignmentId)), hidden: hidden.size > 0 };
}
