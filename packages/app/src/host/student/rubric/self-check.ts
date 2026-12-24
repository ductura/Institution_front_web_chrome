// IDE-F3-WEB-RUBRIKA-SAMOPROVJERA (idea 6, Daniel 17. 12., Ductus#2074 c.7807481355): while writing, the student
// marks, for each part of the text, which criteria of the rubric it addresses and whether they think it meets
// them, and sees which criteria they have covered. It is a personal note: no grade, no level, no number, and it
// is never sent to the teacher; it lives only in this browser. Pure: storage is passed in.
import type { RubricCriterion } from "./read";

/** What the student says of one criterion in one part: they think it is met, they are still working on it, or they cannot tell (OC-36). */
export type SelfMark = "ispunjeno" | "radim" | "nesigurno";
/** The strongest first: the order of the buttons, and the one that names a criterion marked in several parts. */
export const SELF_MARKS: readonly SelfMark[] = ["ispunjeno", "radim", "nesigurno"];

/** A part of the text: the level 2 heading's title without its number, or WHOLE before the first heading. */
export const WHOLE = "" as const;

/** part → criterion id → mark. */
export type SelfCheck = ReadonlyMap<string, ReadonlyMap<string, SelfMark>>;

export const EMPTY: SelfCheck = new Map();

/** The key of one work's note in this browser, per signed-in scope (as the hints' keys) and rubric version. */
export const selfCheckKey = (scope: string, workId: string, version: number) =>
  `ductura.rubric-self.v1:${scope}:${workId.toLowerCase()}:${version}`;

const MAX_PARTS = 200;
const MAX_TEXT = 300;

/** The part of a chapter title as chapterAt names it ("2. Metoda" → "Metoda"); null (no chapter) is WHOLE. */
export function partOf(chapter: { readonly title: string } | null): string {
  if (chapter === null) return WHOLE;
  return chapter.title.replace(/^\d+\.\s*/, "").trim().slice(0, MAX_TEXT);
}

/** The stored note, or EMPTY for anything that is not the shape this file writes; a bad entry is dropped alone. */
export function parseSelfCheck(raw: string | null): SelfCheck {
  if (raw === null) return EMPTY;
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return EMPTY; }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return EMPTY;
  const parts = new Map<string, Map<string, SelfMark>>();
  for (const [part, marks] of Object.entries(value).slice(0, MAX_PARTS)) {
    if (part.length > MAX_TEXT || typeof marks !== "object" || marks === null || Array.isArray(marks)) continue;
    const kept = new Map<string, SelfMark>();
    for (const [criterion, mark] of Object.entries(marks)) {
      if (criterion.length > 0 && criterion.length <= MAX_TEXT && SELF_MARKS.includes(mark as SelfMark)) kept.set(criterion, mark as SelfMark);
    }
    if (kept.size > 0) parts.set(part, kept);
  }
  return parts;
}

export function serializeSelfCheck(check: SelfCheck): string {
  const out: Record<string, Record<string, SelfMark>> = {};
  for (const [part, marks] of check) if (marks.size > 0) out[part] = Object.fromEntries(marks);
  return JSON.stringify(out);
}

/** Sets the mark of a criterion in a part; the same mark again (or null) takes it away. Never changes its input. */
export function setMark(check: SelfCheck, part: string, criterion: string, mark: SelfMark | null): SelfCheck {
  const next = new Map(check);
  const marks = new Map(check.get(part) ?? []);
  if (mark === null || marks.get(criterion) === mark) marks.delete(criterion);
  else marks.set(criterion, mark);
  if (marks.size === 0) next.delete(part);
  else next.set(part, marks);
  return next;
}

export type CriterionStatus = SelfMark | "neoznaceno";

export type CriterionSummary = {
  readonly criterion: RubricCriterion;
  readonly status: CriterionStatus;
  /** The parts that address it, in the order they were first marked. */
  readonly parts: readonly string[];
};

/**
 * Per criterion of the rubric as it is now: "ispunjeno" when some part says so, else "radim" when some part does,
 * else "nesigurno" when some part is marked, else "neoznaceno". A mark of a criterion the rubric no longer has is left out, not counted.
 */
export function summary(criteria: readonly RubricCriterion[], check: SelfCheck): CriterionSummary[] {
  return criteria.map((criterion) => {
    const parts: string[] = [];
    const marked = new Set<SelfMark>();
    for (const [part, marks] of check) {
      const mark = marks.get(criterion.id);
      if (mark === undefined) continue;
      parts.push(part);
      marked.add(mark);
    }
    const status = SELF_MARKS.find((mark) => marked.has(mark)) ?? "neoznaceno";
    return { criterion, status, parts };
  });
}

export function readSelfCheck(store: Pick<Storage, "getItem"> | null, key: string): SelfCheck {
  try { return parseSelfCheck(store?.getItem(key) ?? null); } catch { return EMPTY; }
}

/** Writes the note; a full or refused storage keeps the note on the page only and says so. */
export function writeSelfCheck(store: Pick<Storage, "setItem" | "removeItem"> | null, key: string, check: SelfCheck): boolean {
  if (store === null) return false;
  try {
    if (check.size === 0) store.removeItem(key);
    else store.setItem(key, serializeSelfCheck(check));
    return true;
  } catch {
    return false;
  }
}
