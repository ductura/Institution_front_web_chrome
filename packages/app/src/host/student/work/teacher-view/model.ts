import type { EditorWorkRead } from "../../../../../../../src/components/editor/EditorPage.read.ts";

export type TeacherViewRows = { readonly course: string; readonly title: string; readonly dueAt: string; readonly workState: "not_started" | "in_progress" | "submitted" };

/** The rows of the view, only from a read the student already has (student.assignments.get, student.assignment-work.get). */
export function rowsOf(read: EditorWorkRead): TeacherViewRows | null {
  return read.kind === "ready" ? { course: read.course, title: read.title, dueAt: read.dueAt, workState: read.workState } : null;
}

type ListedWork = {
  readonly assignmentId: string;
  readonly workId: string;
  readonly workKind?: "text" | "slides" | "spreadsheet";
  readonly documentKind?: "text" | "slides";
};

/** The id for the live read comes from the student's own works, not from the URL. */
export function publishedDocumentIdOf(assignmentId: string, works: readonly ListedWork[]): string | null {
  const work = works.find((row) => row.assignmentId === assignmentId);
  if (work === undefined || (work.workKind ?? work.documentKind ?? "text") !== "text") return null;
  return work.workId;
}
