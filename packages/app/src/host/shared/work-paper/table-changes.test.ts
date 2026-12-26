import { describe, expect, it } from "vitest";

import type { TableNode } from "@/domain/document/schema";
import { tableChange } from "./table-changes";

const table = (rows: string[][], rest: Partial<TableNode> = {}): TableNode => ({ type: "table", id: "t" as TableNode["id"], header: true, stripes: false, landscape: false, rows, ...rest });
const HEAD = ["Vrt", "Godina", "Gredica"];
/** Each row as it reads: "-x" went, "+x" came. */
const read = (before: TableNode, after: TableNode) => tableChange(before, after)?.rows.map(({ cells }) => cells.map(({ was, now }) => (was === now ? now : `${was === null ? "" : `-${was}`}${now === null ? "" : `+${now}`}`)).join("|"));

describe("two versions of a table", () => {
  it("tells one changed cell with both its contents, and leaves the rest as it is", () => {
    expect(read(table([HEAD, ["Sjeverni", "2019.", "24"]]), table([HEAD, ["Sjeverni", "2019.", "26"]]))).toEqual(["Vrt|Godina|Gredica", "Sjeverni|2019.|-24+26"]);
  });
  it("tells a row that went or came as that row, not as every cell under it", () => {
    const long = table([HEAD, ["Sjeverni", "2019.", "24"], ["Južni", "2021.", "17"], ["Uz školu", "2022.", "12"]]);
    const short = table([HEAD, ["Sjeverni", "2019.", "24"], ["Uz školu", "2022.", "12"]]);
    expect(read(long, short)).toEqual(["Vrt|Godina|Gredica", "Sjeverni|2019.|24", "-Južni|-2021.|-17", "Uz školu|2022.|12"]);
    expect(read(short, long)![2]).toBe("+Južni|+2021.|+17");
  });
  it("tells a column that went or came as that column", () => {
    const wide = table([HEAD, ["Sjeverni", "2019.", "24"], ["Južni", "2021.", "17"]]);
    const narrow = table([["Vrt", "Gredica"], ["Sjeverni", "24"], ["Južni", "17"]]);
    expect(read(wide, narrow)).toEqual(["Vrt|-Godina|Gredica", "Sjeverni|-2019.|24", "Južni|-2021.|17"]);
    expect(read(narrow, wide)).toEqual(["Vrt|+Godina|Gredica", "Sjeverni|+2019.|24", "Južni|+2021.|17"]);
  });
  it("keeps the heading row a heading when all of it was rewritten, and names each cell's place in the later table", () => {
    const change = tableChange(table([["A", "B"], ["1", "2"]]), table([["C", "D"], ["0", "9"], ["1", "2"]]))!;
    expect(change.rows.map(({ header }) => header)).toEqual([true, false, false]);
    expect(change.rows.map(({ cells }) => cells.map(({ row, column }) => [row, column]))).toEqual([[[0, 0], [0, 1]], [[1, 0], [1, 1]], [[2, 0], [2, 1]]]);
  });
  it("tells a changed title and source", () => {
    const rows = [HEAD, ["Sjeverni", "2019.", "24"]];
    expect(tableChange(table(rows, { title: "Vrtovi" }), table(rows, { title: "Obilježja vrtova", source: "autor" }))).toMatchObject({ title: { was: "Vrtovi", now: "Obilježja vrtova" }, source: { was: "", now: "autor" } });
  });
  it("says nothing of a table whose colours changed, nor of one with merged cells", () => {
    const rows = [HEAD, ["Sjeverni", "2019.", "24"]];
    expect(tableChange(table(rows), table(rows, { stripes: true }))).toBeNull();
    const merges = [{ row: 0, column: 0, rowSpan: 1, columnSpan: 2 }];
    expect(tableChange(table(rows, { merges }), table([HEAD, ["Sjeverni", "2019.", "26"]]))).toBeNull();
  });
  it("loses no cell of either version, whatever the two tables are", () => {
    let seed = 7;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const some = () => { const wide = 1 + next(4); return table(Array.from({ length: 1 + next(5) }, () => Array.from({ length: wide }, () => ["", "a", "b", "c", "d"][next(5)]!)), { header: next(2) === 0 }); };
    for (let i = 0; i < 2000; i++) {
      const [before, after] = [some(), some()];
      const change = tableChange(before, after);
      if (change === null) { expect(after.rows).toEqual(before.rows); continue; }
      const side = (pick: "was" | "now") => change.rows.map(({ cells }) => cells.map((cell) => cell[pick]).filter((cell) => cell !== null)).filter((row) => row.length > 0);
      expect(side("was")).toEqual(before.rows);
      expect(side("now")).toEqual(after.rows);
      expect(change.rows.every(({ cells }) => cells.length === change.rows[0]!.cells.length)).toBe(true);
    }
  });
});
