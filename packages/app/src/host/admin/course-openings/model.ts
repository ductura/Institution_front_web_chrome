// NF-A-OTVARANJA-WEB: pure parts of the administrator's page of opened courses. The server lists every opened
// course at once; the page groups them by academic year, newest first, and offers a merge only into another course.
export type OpeningState = "pending" | "kept" | "merged";

export type Opening = {
  readonly courseId: string;
  readonly name: string;
  readonly academicYear: string;
  readonly aiPolicy: "prohibited" | "partially_allowed" | "encouraged";
  readonly openedAt: string;
  readonly state: OpeningState;
  readonly resolvedAt: string | null;
  readonly mergedInto: string | null;
  readonly similarCourseId: string | null;
};

export type YearGroup = { readonly year: string; readonly openings: readonly Opening[] };
export type MergeTarget = { readonly courseId: string; readonly name: string };

/** Newest academic year first ("2026/2027" sorts as text); inside a year the courses waiting for a decision come first, then by opening time. */
export function groupByYear(openings: readonly Opening[]): readonly YearGroup[] {
  const years = [...new Set(openings.map((o) => o.academicYear))].sort().reverse();
  const weight = (o: Opening) => (o.state === "pending" ? 0 : 1);
  return years.map((year) => ({
    year,
    openings: openings.filter((o) => o.academicYear === year).sort((a, b) => weight(a) - weight(b) || a.openedAt.localeCompare(b.openedAt) || a.courseId.localeCompare(b.courseId)),
  }));
}

/** The courses of the year a course may be merged into: every other one (the server decides what it accepts). */
export function mergeTargets(courseId: string, courses: readonly MergeTarget[]): readonly MergeTarget[] {
  return courses.filter((c) => c.courseId !== courseId);
}

/** The target a merge starts with: the similar course the server named, when it is among the choices. */
export function suggestedTarget(opening: Opening, targets: readonly MergeTarget[]): string {
  return opening.similarCourseId !== null && targets.some((t) => t.courseId === opening.similarCourseId) ? opening.similarCourseId : "";
}

export const pendingCount = (openings: readonly Opening[]): number => openings.filter((o) => o.state === "pending").length;
