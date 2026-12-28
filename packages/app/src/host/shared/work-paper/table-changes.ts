// Two versions of one table as one grid: the later one, with the rows and columns it no longer has put back, and in a changed cell both contents.
import type { TableNode } from "@/domain/document/schema";

export type CellChange = {
  /** The cell of the later table, for its colours; -1 for a row or a column it no longer has. */
  readonly row: number; readonly column: number;
  readonly was: string | null; readonly now: string | null;
};
export type TableChange = {
  readonly rows: readonly { readonly header: boolean; readonly cells: readonly CellChange[] }[];
  readonly title: Words; readonly source: Words;
};
export type Words = { readonly was: string; readonly now: string };
type Pair = readonly [before: number, after: number];

/** The pairs of the best alignment in order, each side otherwise alone (-1); `score` 0 means the two are no pair. */
function align(before: number, after: number, score: (b: number, a: number) => number): Pair[] {
  const best = Array.from({ length: before + 1 }, () => new Array<number>(after + 1).fill(0));
  const scores = Array.from({ length: before }, (_, b) => Array.from({ length: after }, (_, a) => score(b, a)));
  for (let b = before - 1; b >= 0; b--) for (let a = after - 1; a >= 0; a--) {
    const pair = scores[b]![a]!;
    best[b]![a] = Math.max(best[b + 1]![a]!, best[b]![a + 1]!, pair > 0 ? pair + best[b + 1]![a + 1]! : 0);
  }
  const out: Pair[] = [];
  let [b, a] = [0, 0];
  while (b < before && a < after) {
    const pair = scores[b]![a]!;
    if (pair > 0 && best[b]![a] === pair + best[b + 1]![a + 1]!) out.push([b++, a++]);
    // What went stands before what came in its place.
    else if (best[b]![a] === best[b + 1]![a]) out.push([b++, -1]);
    else out.push([-1, a++]);
  }
  while (b < before) out.push([b++, -1]);
  while (a < after) out.push([-1, a++]);
  return out;
}

const sameCell = (one: string, other: string) => (one !== other ? 0 : one.trim() === "" ? 0.1 : 1);

/** Null when the cells cannot be laid side by side (merged ones), or nothing written in the table changed. */
export function tableChange(before: TableNode, after: TableNode): TableChange | null {
  if ((before.merges?.length ?? 0) + (after.merges?.length ?? 0) > 0) return null;
  const words = (was = "", now = ""): Words => ({ was: was.trim(), now: now.trim() });
  const [title, source] = [words(before.title, after.title), words(before.source, after.source)];
  const [wide, wideNow] = [before.rows[0]?.length ?? 0, after.rows[0]?.length ?? 0];
  // Columns are told apart by what is written in them; as many as there were are the same ones.
  const has = (table: TableNode, column: number) => new Set(table.rows.map((row) => row[column]!).filter((cell) => cell.trim() !== ""));
  const [left, right] = [before, after].map((table, i) => Array.from({ length: i === 0 ? wide : wideNow }, (_, column) => has(table, column))) as [Set<string>[], Set<string>[]];
  const columns = wide === wideNow ? left.map((_, column): Pair => [column, column])
    : align(wide, wideNow, (b, a) => [...left[b]!].filter((cell) => right[a]!.has(cell)).length);
  const both = columns.filter(([b, a]) => b >= 0 && a >= 0);
  const rows = align(before.rows.length, after.rows.length, (b, a) => (
    // The heading row is the heading row, whatever is written in it now.
    (b === 0 && a === 0 && before.header && after.header ? 1 : 0) + both.reduce((sum, [from, to]) => sum + sameCell(before.rows[b]![from]!, after.rows[a]![to]!), 0)));
  const grid = rows.map(([b, a]) => ({
    header: (a === 0 && after.header) || (a < 0 && b === 0 && before.header),
    cells: columns.map(([from, to]): CellChange => ({
      row: to < 0 ? -1 : a, column: a < 0 ? -1 : to,
      was: b < 0 || from < 0 ? null : before.rows[b]![from]!, now: a < 0 || to < 0 ? null : after.rows[a]![to]!,
    })),
  }));
  const same = ({ was, now }: Words | CellChange) => was === now;
  return same(title) && same(source) && grid.every(({ cells }) => cells.every(same)) ? null : { rows: grid, title, source };
}
