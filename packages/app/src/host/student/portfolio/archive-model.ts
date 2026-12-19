// "Moja arhiva" (NF-S-ARHIVA-WEB): pure rules over student.archive.get and the caller's own exports. The works come
// grouped by academic year and course in the server's order; the newest export of the caller says what "Izvezi sve"
// shows. No route is called here.
import type { ArchiveWork } from "../../../../../../src/client/student-archive";
import type { StudentDataExport } from "../../../../../../src/client/student-data-export";

export type ArchiveCourse = { readonly courseId: string; readonly courseName: string; readonly works: readonly ArchiveWork[] };
export type ArchiveYear = { readonly year: string; readonly courses: readonly ArchiveCourse[] };

/** The works by academic year, then course, in the order the server gives (newest year first). */
export function groupArchive(works: readonly ArchiveWork[]): ArchiveYear[] {
  const years: { year: string; courses: { courseId: string; courseName: string; works: ArchiveWork[] }[] }[] = [];
  for (const w of works) {
    let year = years.find((y) => y.year === w.academicYear);
    if (!year) years.push((year = { year: w.academicYear, courses: [] }));
    let course = year.courses.find((c) => c.courseId === w.courseId);
    if (!course) year.courses.push((course = { courseId: w.courseId, courseName: w.courseName, works: [] }));
    course.works.push(w);
  }
  return years;
}

/** The latest submission that was not withdrawn: the one the portfolio export stands for; null when there is none. */
export function keptSubmission(work: ArchiveWork): ArchiveWork["submissions"][number] | null {
  return [...work.submissions].reverse().find((s) => !s.withdrawn) ?? null;
}

/** "15. 3. 2027." from the server's YYYY-MM-DD (UTC day); null for a value that is not a day. */
export function dayText(day: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (date.toISOString().slice(0, 10) !== day) return null;
  return `${date.getUTCDate()}. ${date.getUTCMonth() + 1}. ${date.getUTCFullYear()}.`;
}

/** What "Izvezi sve" shows, from the caller's newest export and the token this page was given for it, if any. */
export type ExportView =
  | { readonly kind: "none" }
  | { readonly kind: "preparing" }
  /** `token`: the one-time link, only when this page asked for the export; after a reload the server never returns it. */
  | { readonly kind: "ready"; readonly expiresAt: string | null; readonly token: string | null }
  | { readonly kind: "downloaded" | "expired" };

export type HeldToken = { readonly exportId: string; readonly token: string };

export function exportViewOf(exports: readonly StudentDataExport[], held: HeldToken | null): ExportView {
  const newest = exports[0];
  if (newest === undefined) return { kind: "none" };
  if (newest.state === "requested" || newest.state === "approved") return { kind: "preparing" };
  if (newest.state === "ready") return { kind: "ready", expiresAt: newest.expiresAt, token: held?.exportId === newest.exportId ? held.token : null };
  return { kind: newest.state };
}

/** A new request is offered only when no export of the caller is open (the server refuses a second with 409). */
export const canRequest = (view: ExportView): boolean => view.kind === "none" || view.kind === "downloaded" || view.kind === "expired";
