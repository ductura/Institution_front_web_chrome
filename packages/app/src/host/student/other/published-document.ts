// The student's own text document for an assignment (moved here from the removed "Kako vidi nastavnik" page, ED-MENTOR-POGLED).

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
