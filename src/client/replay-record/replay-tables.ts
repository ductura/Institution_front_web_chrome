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

/**
 * The cells of merges `whole` has and `parts` has not. Their texts stand joined in the first one, without the spaces at their edges
 * as the editor joins them, so only those spaces (`edges`) went and only the joining ones (`joints`) came.
 */
function joinedCells(parts: PmNode, whole: PmNode): Map<string, { edges: string; joints: string }> {
  const joined = new Map<string, { edges: string; joints: string }>();
  const old = new Set(mergesOf(parts).map((m) => JSON.stringify([m.row, m.column, m.rowSpan, m.columnSpan])));
  for (const m of mergesOf(whole)) {
    if (old.has(JSON.stringify([m.row, m.column, m.rowSpan, m.columnSpan]))) continue;
    const inside = ({ r, c }: Cell) => r >= m.row && r < m.row + m.rowSpan && c >= m.column && c < m.column + m.columnSpan;
    const all = cellsOf(parts).filter(inside).map(({ text }) => text);
    const texts = all.map((text) => text.trim()).filter((text) => text !== "");
    const edges = all.map((text) => (text.trim() === "" ? text : text.slice(0, text.length - text.trimStart().length) + text.slice(text.trimEnd().length))).join("");
    const now = cellsOf(whole).filter(inside);
    if (now[0]?.text !== texts.join(" ") || now.some(({ text }, i) => i > 0 && text !== "")) continue;
    now.forEach((cell, i) => joined.set(keyOf(cell), i === 0 ? { edges, joints: " ".repeat(Math.max(0, texts.length - 1)) } : { edges: "", joints: "" }));
  }
  return joined;
}

type Axis = "row" | "column";
const byPlace = (merges: readonly Merge[]) => merges.map((m) => [m.row, m.column, m.rowSpan, m.columnSpan].join()).sort().join(";");

/** The rows or the columns of a table: `texts` of its cells, and `key` of those with the parts of merges in them. */
function linesOf(table: PmNode, axis: Axis): { key: string; texts: string[] }[] {
  const rows = table.attrs.rows as readonly (readonly string[])[];
  const parts = rows.map((row) => row.map(() => ""));
  for (const m of mergesOf(table)) {
    for (let r = 0; r < m.rowSpan; r += 1) for (let c = 0; c < m.columnSpan; c += 1) parts[m.row + r]![m.column + c] = [r, c, m.rowSpan, m.columnSpan].join();
  }
  const turned = <T,>(grid: readonly (readonly T[])[]) => (axis === "row" ? grid.map((line) => [...line]) : grid[0]!.map((_, c) => grid.map((line) => line[c]!)));
  const shapes = turned(parts);
  return turned(rows).map((texts, n) => ({ key: JSON.stringify([texts, shapes[n]]), texts }));
}

/**
 * The changed cells when whole rows (or columns) of the same grid stand in another order: each is compared with itself, wherever it
 * stood. Undefined when no line with text is found whole in another place, or the merges did not go with their lines.
 */
function movedLines(before: PmNode, after: PmNode, axis: Axis): ReplayCellChange[] | undefined {
  const old = linesOf(before, axis);
  const now = linesOf(after, axis);
  const from = now.map(({ key }, n) => (old[n]!.key === key ? n : -1));
  const left = new Map<string, number[]>();
  old.forEach(({ key }, n) => { if (from[n] === -1) left.set(key, [...(left.get(key) ?? []), n]); });
  let moved = false;
  now.forEach(({ key, texts }, n) => {
    if (from[n] !== -1) return;
    from[n] = left.get(key)?.shift() ?? -1;
    if (from[n] !== -1 && texts.some((text) => text !== "")) moved = true;
  });
  if (!moved) return;
  // The lines that are not found whole were changed too; they keep their order.
  const rest = [...left.values()].flat().sort((a, b) => a - b);
  from.forEach((at, n) => { if (at === -1) from[n] = rest.shift()!; });
  const place = new Map(from.map((at, n) => [at, n]));
  if (byPlace(mergesOf(before).map((m) => ({ ...m, [axis]: place.get(m[axis])! }))) !== byPlace(mergesOf(after))) return;
  return now.flatMap(({ texts }, n) => texts.flatMap((text, i) => {
    const was = old[from[n]!]!.texts[i]!;
    return was === text ? [] : [{ place: axis === "row" ? `${n}:${i}` : `${i}:${n}`, before: was, after: text }];
  }));
}

/**
 * The cells whose text changed between two forms of one table; without one of them the table is new or gone, with all its text.
 * In another grid (a row or a column) a cell that is there as it was has only moved, and in the same one a whole
 * row or column in another place has too, unless the step is `pasted`: pasted text is new wherever it equals the old. The title and
 * the source are not cells.
 */
export function cellChanges(before: PmNode | undefined, after: PmNode | undefined, pasted = false): ReplayCellChange[] {
  const old = cellsOf(before);
  const now = cellsOf(after);
  const row = (cell: { r: number; c: number }, was: string, is: string) => (was === is ? [] : [{ place: keyOf(cell), before: was, after: is }]);
  if (before && after && old.length === now.length && old.every(({ r, c }, i) => r === now[i]!.r && c === now[i]!.c)) {
    const merged = joinedCells(before, after);
    const split = joinedCells(after, before);
    const inPlace = now.flatMap((cell, i) => {
      const join = merged.get(keyOf(cell));
      const cut = split.get(keyOf(cell));
      return join ? row(cell, join.edges, join.joints) : cut ? row(cell, cut.joints, cut.edges) : row(cell, old[i]!.text, cell.text);
    });
    // One changed cell is an edit of it. Lines have moved only when that leaves less changed than reading every cell in its place.
    if (pasted || inPlace.length < 2) return inPlace;
    return (["row", "column"] as const).map((axis) => movedLines(before, after, axis))
      .reduce<ReplayCellChange[]>((best, one) => (one && one.length < best.length ? one : best), inPlace);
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
