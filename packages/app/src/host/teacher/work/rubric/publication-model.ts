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
  /** OC-133, OC-8: the text for single criteria; left out when there is none. */
  readonly criterionExplanations?: readonly Explanation[];
  /** OC-8: false when every criterion has a level or does not apply, true when the teacher confirmed the rest. */
  readonly unassessedConfirmed?: boolean;
};

export type Explanation = { readonly criterionId: string; readonly explanation: string; readonly notApplicable: boolean };
/** What was entered beside the criteria: a text by criterion, and the criteria that do not apply. */
export type Beside = { readonly texts: ReadonlyMap<string, string>; readonly excluded: ReadonlySet<string> };
export const NOTHING_BESIDE: Beside = { texts: new Map(), excluded: new Set() };

/** One entry per criterion of the rubric that has a text, in the rubric's order; undefined when a text is over the
 *  limit or a criterion that does not apply has no reason. */
export function explanationsOf(rubric: Rubric, beside: Beside): readonly Explanation[] | undefined {
  const out: Explanation[] = [];
  for (const { id } of rubric) {
    const explanation = studentText(beside.texts.get(id) ?? "");
    const notApplicable = beside.excluded.has(id);
    if (explanation === undefined || (notApplicable && explanation === null)) return undefined;
    if (explanation !== null) out.push({ criterionId: id, explanation, notApplicable });
  }
  return out;
}

/** Titles of the criteria the publication would leave without a level and without "does not apply", alphabetical. */
export function unassessed(rubric: Rubric, input: PublicationInput): readonly string[] {
  const done = new Set([
    ...input.selectedLevels.map((l) => l.criterionId),
    ...(input.criterionExplanations ?? []).filter((e) => e.notApplicable).map((e) => e.criterionId),
  ]);
  return rubric.filter((c) => !done.has(c.id)).map((c) => c.title).sort((a, b) => a.localeCompare(b, "hr"));
}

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
export function inputOf(
  rubricVersion: number, marks: readonly Mark[], ticked: ReadonlySet<string>, text: string, rubric: Rubric = [], beside: Beside = NOTHING_BESIDE,
): PublicationInput | null {
  const feedback = studentText(text);
  const explanations = explanationsOf(rubric, beside);
  if (feedback === undefined || explanations === undefined) return null;
  const selectedLevels = shownLevels(marks, ticked).filter((l) => !beside.excluded.has(l.criterionId));
  if (selectedLevels.length === 0 && feedback === null && explanations.length === 0) return null;
  const input = { rubricVersion, selectedLevels, feedback, ...(explanations.length > 0 && { criterionExplanations: explanations }) };
  return rubric.length === 0 ? input : { ...input, unassessedConfirmed: unassessed(rubric, input).length > 0 };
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
