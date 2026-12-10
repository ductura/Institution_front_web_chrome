// NF-N-IZVOZ-WEB: the address of the status export (CSV or Excel) of one assignment or of one course. The
// path comes from the contract of teacher.assignment-status-export.get and teacher.course-status-export.get;
// the browser downloads it, so the screen holds no network primitive of its own. The server decides who may
// download (a teacher of the course) and says 403 or 404 otherwise.
import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };

export const EXPORT_FORMATS = ["csv", "xlsx"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export type ExportScope = "assignment" | "course";

const OPERATION = {
  assignment: migrationContracts["teacher.assignment-status-export.get"],
  course: migrationContracts["teacher.course-status-export.get"],
} as const;

/** The download path for the scope and id, or null for a blank id (no link is better than a broken one). */
export function statusExportPath(scope: ExportScope, id: string, format: ExportFormat): string | null {
  if (id.trim() === "" || !EXPORT_FORMATS.includes(format)) return null;
  const path = OPERATION[scope].path.replace(/\{\w+\}/, encodeURIComponent(id));
  return `${path}?format=${format}`;
}

/** The courses of the cards that name theirs, once each, in alphabetical order (no ranking). */
export function exportCourses(cards: readonly { readonly courseId?: string; readonly courseName: string }[]): readonly { id: string; name: string }[] {
  const seen = new Map<string, string>();
  for (const card of cards) if (card.courseId !== undefined && card.courseId !== "" && !seen.has(card.courseId)) seen.set(card.courseId, card.courseName);
  return [...seen].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "hr") || a.id.localeCompare(b.id));
}
