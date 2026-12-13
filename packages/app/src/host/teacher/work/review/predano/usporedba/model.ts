// Pure rules of the P3 comparison: the server's blocks of two submitted versions grouped by heading into
// chapters, the changed paragraphs counted, and the list of changes for "Od zadnjeg pregleda".
// The word diff itself is the one of N-11 (n11/model.ts); nothing is written and no network call is made here.
import { diffRows, type N11Block, type N11Row } from "../../../../n11/model";

export type Section = { readonly title: string; readonly rows: readonly N11Row[] };
export type ChangeKind = "added" | "removed" | "changed";
export type Change = {
  readonly key: number;
  readonly chapter: string;
  readonly kind: ChangeKind;
  /** The paragraph in the older version; "" when it was added. */
  readonly before: string;
  /** The paragraph in the newer version; "" when it was removed. */
  readonly after: string;
};

const isHeading = (b: N11Block): boolean => b.kind === "heading";

/** The text of a row in the newer version ("" for a removed block). */
export function afterText(row: N11Row): string {
  if (row.change === "removed") return "";
  if (row.change === "changed") return row.parts.filter((p) => p.kind !== "removed").map((p) => p.text).join("");
  return row.text;
}

/** The text of a row in the older version ("" for an added block). */
export function beforeText(row: N11Row): string {
  if (row.change === "added") return "";
  if (row.change === "changed") return row.parts.filter((p) => p.kind !== "added").map((p) => p.text).join("");
  return row.text;
}

/** An unchanged or added heading names its chapter; a removed one stays in the rows so the removal is seen. */
export function sections(blocks: readonly N11Block[]): readonly Section[] {
  const groups: { title: string; blocks: N11Block[] }[] = [{ title: "", blocks: [] }];
  for (const block of blocks) {
    if (isHeading(block) && block.change !== "removed") groups.push({ title: block.text, blocks: [] });
    else groups[groups.length - 1]!.blocks.push(block);
  }
  return groups.map((g) => ({ title: g.title, rows: diffRows(g.blocks) })).filter((s) => s.title !== "" || s.rows.length > 0);
}

export const isChanged = (row: N11Row): boolean => row.change !== "unchanged";

/** "Samo razlike": the changed rows of every chapter, chapters without a change dropped. */
export function onlyChanged(all: readonly Section[]): readonly Section[] {
  return all.map((s) => ({ title: s.title, rows: s.rows.filter(isChanged) })).filter((s) => s.rows.length > 0);
}

export const changedCount = (all: readonly Section[]): number => all.reduce((n, s) => n + s.rows.filter(isChanged).length, 0);

/** Every change in reading order, for the step-by-step list of "Od zadnjeg pregleda". */
export function changes(all: readonly Section[], untitled: string): readonly Change[] {
  const list: Change[] = [];
  for (const section of all) {
    for (const row of section.rows) {
      if (!isChanged(row)) continue;
      list.push({ key: list.length, chapter: section.title || untitled, kind: row.change === "unchanged" ? "changed" : row.change, before: beforeText(row), after: afterText(row) });
    }
  }
  return list;
}

/** The older submitted versions the newest can be compared with, newest first (the newest itself is left out). */
export const olderRevisions = (submitted: readonly { readonly revision: number }[]): readonly number[] => submitted.slice(1).map((v) => v.revision);
