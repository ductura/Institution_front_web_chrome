import type { Node as PmNode } from "@tiptap/pm/model";

import { difference } from "./text-difference";

/**
 * What one step did to the text of one cell of a table: its wording before and after, or only the text moved by a merge. `place`
 * is the cell's row and column. A table is an atom, so none of this is part of the block's own text.
 */
export type ReplayCellChange = { readonly place: string; readonly before: string; readonly after: string };

type Merge = { row: number; column: number; rowSpan: number; columnSpan: number };
type Cell = { r: number; c: number; text: string };

const cellsOf = (table: PmNode | undefined): Cell[] =>
  ((table?.attrs.rows ?? []) as readonly (readonly string[])[]).flatMap((row, r) => row.map((text, c) => ({ r, c, text })));
const keyOf = ({ r, c }: { r: number; c: number }) => `${r}:${c}`;
const mergesOf = (table: PmNode) => (table.attrs.merges ?? []) as readonly Merge[];

/** The cells of merges `whole` has and `parts` has not: their texts stand joined in the first one, so only the joining spaces are new. */
function joinedCells(parts: PmNode, whole: PmNode): Map<string, string> {
  const joined = new Map<string, string>();
  const old = new Set(mergesOf(parts).map((m) => JSON.stringify([m.row, m.column, m.rowSpan, m.columnSpan])));
  for (const m of mergesOf(whole)) {
    if (old.has(JSON.stringify([m.row, m.column, m.rowSpan, m.columnSpan]))) continue;
    const inside = ({ r, c }: Cell) => r >= m.row && r < m.row + m.rowSpan && c >= m.column && c < m.column + m.columnSpan;
    const texts = cellsOf(parts).filter(inside).map(({ text }) => text).filter((text) => text !== "");
    const now = cellsOf(whole).filter(inside);
    if (now[0]?.text !== texts.join(" ") || now.some(({ text }, i) => i > 0 && text !== "")) continue;
    now.forEach((cell, i) => joined.set(keyOf(cell), i === 0 ? " ".repeat(Math.max(0, texts.length - 1)) : ""));
  }
  return joined;
}

/**
 * The cells whose text changed between two forms of one table; without one of them the table is new or gone, with all its text.
 * In another grid (a row or a column) a cell that is there as it was has only moved. The title and the source are not cells.
 */
export function cellChanges(before: PmNode | undefined, after: PmNode | undefined): ReplayCellChange[] {
  const old = cellsOf(before);
  const now = cellsOf(after);
  const row = (cell: { r: number; c: number }, was: string, is: string) => (was === is ? [] : [{ place: keyOf(cell), before: was, after: is }]);
  if (before && after && old.length === now.length && old.every(({ r, c }, i) => r === now[i]!.r && c === now[i]!.c)) {
    const merged = joinedCells(before, after);
    const split = joinedCells(after, before);
    return now.flatMap((cell, i) => {
      const key = keyOf(cell);
      return merged.has(key) ? row(cell, "", merged.get(key)!) : split.has(key) ? row(cell, split.get(key)!, "") : row(cell, old[i]!.text, cell.text);
    });
  }
  const left = new Map<string, Cell[]>();
  for (const cell of old) {
    if (cell.text === "") continue;
    const same = left.get(cell.text);
    if (same) same.push(cell);
    else left.set(cell.text, [cell]);
  }
  const fresh = now.filter(({ text }) => text !== "" && left.get(text)?.shift() === undefined);
  const gone = new Map([...left.values()].flat().map((cell) => [keyOf(cell), cell]));
  const changed = fresh.flatMap((cell) => {
    const was = gone.get(keyOf(cell))?.text ?? "";
    gone.delete(keyOf(cell));
    return row(cell, was, cell.text);
  });
  return [...changed, ...[...gone.values()].flatMap((cell) => row(cell, cell.text, ""))];
}

/** What the cells lost and gained, cell by cell, as the server counts it: the part between a cell's unchanged start and end. */
export function cellText(cells: readonly ReplayCellChange[], between: string): { removed: string; inserted: string } {
  const parts = cells.map(({ before, after }) => difference(before, after));
  const join = (side: "removed" | "inserted") => parts.map((part) => part[side]).filter((text) => text !== "").join(between);
  return { removed: join("removed"), inserted: join("inserted") };
}
