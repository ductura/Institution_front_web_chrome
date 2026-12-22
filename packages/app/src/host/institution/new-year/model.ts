// NF-A-NOVA-GODINA-WEB: pure parts of the administrator's "Nova akademska godina" wizard. The server decides what
// each course does (create / exists / same_name / no_holder); the page only offers the ones it will create.
export const YEAR_PATTERN = /^([0-9]{4})\/([0-9]{4})$/;
export type Action = "create" | "exists" | "same_name" | "no_holder";

export type PreviewCourse = {
  readonly sourceCourseId: string;
  readonly name: string;
  readonly aiPolicy: "prohibited" | "partially_allowed" | "encouraged";
  readonly holderId: string | null;
  readonly groups: readonly string[];
  readonly outcome: Action;
  readonly courseId: string | null;
};

/** "2026/2027" is a year when its second number is the first plus one. */
export function isAcademicYear(value: string): boolean {
  const m = YEAR_PATTERN.exec(value);
  return m !== null && Number(m[2]) === Number(m[1]) + 1;
}

/** The year after the newest known one; with none known, null (the administrator types it). */
export function suggestedYear(known: readonly string[]): string | null {
  const valid = known.filter(isAcademicYear).sort();
  const last = valid.at(-1);
  if (last === undefined) return null;
  const start = Number(last.slice(0, 4)) + 1;
  return `${start}/${start + 1}`;
}

/** The years to choose from: the known ones and the suggested next one, newest first, each once. */
export function yearChoices(known: readonly string[]): readonly string[] {
  const next = suggestedYear(known);
  return [...new Set([...(next === null ? [] : [next]), ...known.filter(isAcademicYear)])].sort().reverse();
}

/** Only a course the server would create can be carried over. */
export const transferable = (courses: readonly PreviewCourse[]): readonly PreviewCourse[] => courses.filter((c) => c.outcome === "create");

/** The ids to send: the chosen ones that are still transferable, in the list's order. */
export function chosenIds(courses: readonly PreviewCourse[], chosen: ReadonlySet<string>): readonly string[] {
  return transferable(courses).filter((c) => chosen.has(c.sourceCourseId)).map((c) => c.sourceCourseId);
}

/** Opened courses of one year, the pending ones first (the decision itself is made on the opened courses page). */
export function openingsOfYear<T extends { academicYear: string; state: string; name: string }>(openings: readonly T[], year: string): readonly T[] {
  return openings.filter((o) => o.academicYear === year).sort((a, b) => Number(b.state === "pending") - Number(a.state === "pending") || a.name.localeCompare(b.name, "hr"));
}
