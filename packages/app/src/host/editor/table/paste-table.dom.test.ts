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
  it.each(["\r", "\n", "\r\n"])("keeps TSV rows separated by %j", (separator) => {
    expect(parsePastedTable("", ["a\tb", "1\t2"].join(separator))).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("preserves rows with mixed line endings and leaves surrounding text to the editor", () => {
    const text = "a\tb\r1\t2\r\n3\t4\n5\t6";
    expect(parsePastedTable("", text)).toEqual([["a", "b"], ["1", "2"], ["3", "4"], ["5", "6"]]);
    expect(parsePastedTable("", "Naslov\r" + text)).toBeNull();
  });
  it.each(["\r", "\n", "\r\n"])("keeps an Excel line break %j and a tab inside one cell", (separator) => {
    const text = `a\t"b${separator}c\td"\r\n1\t2`;
    expect(parsePastedTable("", text)).toEqual([["a", "b c d"], ["1", "2"]]);
    expect(parsePastedTable("", '"a\tb\rc\td"')).toBeNull();
  });
  it("keeps doubled quotes, empty columns and literal quotes while ignoring blank lines", () => {
    expect(parsePastedTable("", 'a\t\t"b""c"\r\n\r\n1\t2"\t')).toEqual([["a", "", 'b"c'], ["1", '2"', ""]]);
  });
  it("leaves incomplete or malformed quoted cells to the editor without consuming any text", () => {
    expect(parsePastedTable("", 'a\tb\nc\t"d\ne\tf')).toBeNull();
    expect(parsePastedTable("", 'a\tb\nc\t"d"e')).toBeNull();
  });
  it("refuses one column, empty cells and oversized tables", () => {
    const one = "<table><tr><td>x</td></tr></table>";
    expect(parsePastedTable(one, "", cellOf(one))).toBeNull();
    const empty = "<table><tr><td></td><td></td></tr></table>";
    expect(parsePastedTable(empty, "", cellOf(empty))).toBeNull();
    const big = Array.from({ length: 1501 }, () => "x\ty").join("\n");
    expect(parsePastedTable("", big)).toBeNull();
  });
  // SIG-EDITOR-WEB: spans from the clipboard are bounded before the grid is built.
  it("refuses huge colspan and rowspan before building the grid", () => {
    const wide = "<table><tr><td colspan=1000>a</td><td>b</td></tr>" + "<tr><td colspan=1000>c</td></tr>".repeat(20) + "</table>";
    expect(parsePastedTable(wide, "", cellOf(wide))).toBeNull();
    const tall = "<table>" + "<tr><td rowspan=65534 colspan=1000>x</td><td>y</td></tr>".repeat(30) + "</table>";
    const started = performance.now();
    expect(parsePastedTable(tall, "", cellOf(tall))).toBeNull();
    expect(performance.now() - started).toBeLessThan(1000);
    const rows = "<table>" + "<tr><td>a</td><td>b</td></tr>".repeat(12_001) + "</table>";
    expect(parsePastedTable(rows, "", cellOf(rows))).toBeNull();
  });
  it("still reads a span that runs past the last row", () => {
    const html = "<table><tr><td rowspan=9999>A</td><td>1</td></tr><tr><td>2</td></tr></table>";
    expect(parsePastedTable(html, "", cellOf(html))).toEqual([["A", "1"], ["", "2"]]);
  });
  it("words the notice with Croatian plurals", () => {
    expect(pastedTableNotice([["a", "b"]])).toContain("1 redak, 2 stupca");
    expect(pastedTableNotice(Array.from({ length: 5 }, () => ["a", "b", "c", "d", "e"]))).toContain("5 redaka, 5 stupaca");
  });
});

// ED-LIJEPLJENJE-TABLICA-GUBI-TEKST: the host takes only a clipboard that is one table; the rest is the editor's own paste.
describe("a table with something beside it", () => {
  const table = "<table><tr><td>a</td><td>b</td></tr></table>";
  it.each([
    ["text before", `<p>Tekst</p>${table}`], ["text after", `${table}<p>Tekst</p>`], ["a second table", table + table],
    ["a picture", `${table}<img src="x.png">`], ["a caption", table.replace("<tr>", "<caption>Naslov</caption><tr>")],
    ["the editor's own table block", `<div data-atom="table">${table}</div>`],
  ])("is left to the editor: %s", (_name, html) => {
    expect(parsePastedTable(html, "")).toBeNull();
  });
  it("is still one table inside the wrapping of Excel and Word", () => {
    const html = `<html><head><style>td { color: red }</style></head><body><!--StartFragment--><div class="WordSection1">\n${table}\n<p class="MsoNormal">&nbsp;</p></div><!--EndFragment--></body></html>`;
    expect(parsePastedTable(html, "")).toEqual([["a", "b"]]);
  });
});
