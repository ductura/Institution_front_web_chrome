// @vitest-environment jsdom
import { describe, expect, it } from "vitest";

import { parsePastedTable, pastedTableNotice } from "./paste-table.ts";

const cellOf = (html: string) => (): Document | null => new DOMParser().parseFromString(html, "text/html");

describe("pasted table (C-60)", () => {
  it("reads an HTML table, pads short rows and expands colspan", () => {
    const html = "<table><tr><td colspan=2>A</td><td>B</td></tr><tr><td>1</td><td> 2\n x </td></tr></table>";
    expect(parsePastedTable(html, "", cellOf(html))).toEqual([["A", "", "B"], ["1", "2 x", ""]]);
  });
  // Codex review of 1724e833: a cell spanning rows keeps its column below it, the next value stays in its own column.
  it("keeps the columns of the rows under a rowspan cell", () => {
    const html = "<table><tr><td rowspan=2>Group A</td><td>10</td></tr><tr><td>20</td></tr></table>";
    expect(parsePastedTable(html, "", cellOf(html))).toEqual([["Group A", "10"], ["", "20"]]);
    const wide = "<table><tr><td>x</td><td rowspan=2 colspan=2>M</td><td>y</td></tr><tr><td>1</td><td>2</td></tr></table>";
    expect(parsePastedTable(wide, "", cellOf(wide))).toEqual([["x", "M", "", "y"], ["1", "", "", "2"]]);
  });
  it("reads tab-separated text with at least two lines", () => {
    expect(parsePastedTable("", "a\tb\r\n1\t2\n")).toEqual([["a", "b"], ["1", "2"]]);
    expect(parsePastedTable("", "a\tb")).toBeNull();
    expect(parsePastedTable("", "a\nb")).toBeNull();
  });
  it("refuses one column, empty cells and oversized tables", () => {
    const one = "<table><tr><td>x</td></tr></table>";
    expect(parsePastedTable(one, "", cellOf(one))).toBeNull();
    const empty = "<table><tr><td></td><td></td></tr></table>";
    expect(parsePastedTable(empty, "", cellOf(empty))).toBeNull();
    const big = Array.from({ length: 1501 }, () => "x\ty").join("\n");
    expect(parsePastedTable("", big)).toBeNull();
  });
  it("words the notice with Croatian plurals", () => {
    expect(pastedTableNotice([["a", "b"]])).toContain("1 redak, 2 stupca");
    expect(pastedTableNotice(Array.from({ length: 5 }, () => ["a", "b", "c", "d", "e"]))).toContain("5 redaka, 5 stupaca");
  });
});
