// NTE-KLG-1: "Predano x od y" per student and the CSV of the list as it is shown (group and state filters
// applied). Only what teacher.course-students.get already gives this course's teacher; nothing more is read.
// A count of submitted works is not a ranking: the list keeps its order by surname or by state.
import { downloadBlob } from "@/components/editor/EarlierDraft";

import { stateLine, type RosterStudent } from "./model";
import { courseStudentsMessages as text } from "./messages.hr";

/** Submitted works of the student and all works; "unknown" states count in neither direction as submitted. */
export function submittedCount(student: RosterStudent): { readonly submitted: number; readonly total: number } {
  return { submitted: student.works.filter((w) => w.status === "submitted").length, total: student.works.length };
}

const FORMULA_START = /^[=+\-@\t\r]/u;
/** A CSV cell: quoted when it holds a separator, quote or line break; a text a spreadsheet would run as a formula gets a leading apostrophe. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/u.test(safe) ? `"${safe.replace(/"/gu, '""')}"` : safe;
}
/** UTF-8 marker so a spreadsheet reads the diacritics; rows end with CRLF (RFC 4180). */
const BOM = "\uFEFF";

/** One row per listed student, in the list's order; one column per assignment of the course, in the order first seen. */
export function rosterCsv(students: readonly RosterStudent[]): string {
  const columns = new Map<string, string>();
  for (const s of students) for (const w of s.works) if (!columns.has(w.assignmentId)) columns.set(w.assignmentId, w.title ?? text.noAssignmentTitle);
  const head = [text.csvName, text.csvGroup, text.csvSubmitted, ...columns.values()];
  const rows = students.map((s) => {
    const { submitted, total } = submittedCount(s);
    const byId = new Map(s.works.map((w) => [w.assignmentId, w]));
    return [s.name ?? text.noName, s.group ?? "", text.submittedOf(submitted, total),
      ...[...columns.keys()].map((id) => { const w = byId.get(id); return w === undefined ? "" : stateLine(w); })];
  });
  return BOM + [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** A file name from the course name: no characters a system refuses, never empty. */
export function rosterFileName(courseName: string | undefined): string {
  const clean = (courseName ?? "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${clean === "" ? text.csvFileFallback : `${clean} - ${text.csvFileFallback}`}.csv`;
}

/** Saves the shown list as a CSV file in the browser, through the app's one download helper. */
export function downloadRosterCsv(students: readonly RosterStudent[], courseName: string | undefined): void {
  downloadBlob(new Blob([rosterCsv(students)], { type: "text/csv;charset=utf-8" }), rosterFileName(courseName));
}
