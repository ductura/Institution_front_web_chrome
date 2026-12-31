// NF-N-OBRAZ-WEB: what the teacher publishes to the student from one work. The private note of a mark never
// enters this model: only the levels the teacher ticked and the text written for the student.
import type { Rubric } from "../../rubric/rubric-model";
import type { Level, Mark } from "./rubric-marks-model";
import { DEFAULT_STAMP, type Stamp } from "../../../settings/region/region";

export const STUDENT_TEXT_MAX = 2000;

export type PublicationInput = {
  readonly rubricVersion: number;
  readonly selectedLevels: readonly { readonly criterionId: string; readonly level: Level }[];
  readonly feedback: string | null;
};

/** The text as the contract wants it: trimmed, null when empty; undefined when it is over the limit. */
export function studentText(text: string): string | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  return trimmed.length > STUDENT_TEXT_MAX ? undefined : trimmed;
}

/** The empty guided form: each part heading with a blank line to write on. */
export const templateOf = (parts: readonly string[]): string => parts.map((part) => `${part}\n`).join("\n");

/** The text without the headings of the guided form under which nothing was written. */
export function filledText(text: string, parts: readonly string[]): string {
  const lines = text.split("\n");
  const heading = (line: string) => parts.includes(line.trim());
  return lines.filter((line, i) => {
    if (!heading(line)) return true;
    const next = lines.slice(i + 1).find((other) => other.trim() !== "");
    return next !== undefined && !heading(next);
  }).join("\n").replace(/\n{3,}/g, "\n\n");
}

/** Only a criterion that has a level can be shown to the student. */
export const markedIds = (marks: readonly Mark[]): ReadonlySet<string> =>
  new Set(marks.filter((m) => m.level !== null).map((m) => m.criterionId));

/** The levels the student would see: ticked and still marked, in the server's order. Never the notes. */
export function shownLevels(marks: readonly Mark[], ticked: ReadonlySet<string>): PublicationInput["selectedLevels"] {
  return marks.flatMap((m) => (m.level !== null && ticked.has(m.criterionId) ? [{ criterionId: m.criterionId, level: m.level }] : []));
}

/** The request, or null when there is nothing to publish or the text is too long. */
export function inputOf(rubricVersion: number, marks: readonly Mark[], ticked: ReadonlySet<string>, text: string): PublicationInput | null {
  const feedback = studentText(text);
  if (feedback === undefined) return null;
  const selectedLevels = shownLevels(marks, ticked);
  return selectedLevels.length === 0 && feedback === null ? null : { rubricVersion, selectedLevels, feedback };
}

/** What the confirmation lists: criteria alphabetical (PRODUCT §5), each with the label of the chosen level. */
export function previewRows(rubric: Rubric, input: PublicationInput): readonly { title: string; level: string }[] {
  const byId = new Map(rubric.map((c) => [c.id, c]));
  return input.selectedLevels
    .flatMap(({ criterionId, level }) => {
      const criterion = byId.get(criterionId);
      return criterion === undefined ? [] : [{ title: criterion.title, level: criterion.levels[level].label }];
    })
    .sort((a, b) => a.title.localeCompare(b.title, "hr"));
}

/** "13. 12. 2026." in Zagreb time; null when the server's instant cannot be read. */
export function publishedDate(iso: string, stamp: Stamp = DEFAULT_STAMP): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return stamp.date(ms);
}
