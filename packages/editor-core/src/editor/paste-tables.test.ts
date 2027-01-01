// @vitest-environment jsdom
// ED-LIJEPLJENJE-TABLICA-GUBI-TEKST: a paste that holds text and tables keeps all of it, in order, as one undo step and
// one recorded paste that replays to the same document. Every value is invented.
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MAX_TABLE_CELLS, MAX_TABLE_CELL_CODE_POINTS, type CanonicalDocumentV4 } from "../document/document/schema";
import { FIXTURE_V4 } from "../document/document/fixture-v4";
import { revisionZeroDocumentV4, revisionZeroDocumentV5 } from "../document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../document/forensics/evidence-replay-v2";
import type { JcsJsonValue } from "../document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../document/forensics/replay/edit-steps-versioned-browser-replayer";
import { EvidenceRecorder, changeOf } from "./capture";
import { V4_CORE_EXTENSIONS, validBlockAtom } from "./extensions-v4";
import { canonicalToTiptapV4, canonicalToTiptapV5, tiptapToCanonicalV4, tiptapToCanonicalV5 } from "./interop-v4";
import { htmlCellRange } from "./paste-tables";
import { onlyTable, pastedTables, rowsOfTable } from "./table-blocks";
import { createEditorExtensionsV4, createEditorExtensionsV5 } from "./schema";
import { SourceObserver, sourceOfChange } from "./source";
import { StorableInput } from "./storable-input";

const cells = (rows: string[][]) => `<table class="MsoTableGrid"><tbody>${rows.map((row) =>
  `<tr>${row.map((cell) => `<td style="border:solid"><p class="MsoNormal">${cell}<o:p></o:p></p></td>`).join("")}</tr>`).join("")}</tbody></table>`;
const WORD = `<html xmlns:w="urn:schemas-microsoft-com:office:word"><body><!--StartFragment--><h1>Naslov</h1>
<p class="MsoNormal">Prije <b>tablice</b>.</p>${cells([["Grad", "Broj"], ["Prvi", "1"]])}
<p class="MsoNormal">Između.</p>${cells([["A", "B"], ["C", "D"]])}<p class="MsoNormal">Poslije.</p><!--EndFragment--></body></html>`;
const WEB = "<h2>Naslov</h2><p>Prije tablice.</p><table><caption>Popis gradova</caption><tr><th>Grad</th><th>Broj</th></tr><tr><td>Prvi</td><td>1</td></tr></table><p>Poslije.</p>";

let editor: Editor;
afterEach(() => editor?.destroy());

type Doc = CanonicalDocumentV4 | ReturnType<typeof revisionZeroDocumentV5>;
function open(version: 4 | 5, initial: Doc = version === 5 ? revisionZeroDocumentV5() : revisionZeroDocumentV4()) {
  const observer = new SourceObserver();
  const recorder = new EvidenceRecorder(undefined, version);
  const sources: string[] = [];
  editor = new Editor({
    element: document.createElement("div"),
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: [...(version === 5 ? createEditorExtensionsV5() : createEditorExtensionsV4()), StorableInput, observer.extension],
    content: (version === 5 ? canonicalToTiptapV5(initial as never) : canonicalToTiptapV4(initial as never)) as JSONContent,
  });
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    const all = [transaction, ...appendedTransactions];
    if (!transaction.docChanged) return;
    const source = sourceOfChange(all, observer.take(all));
    sources.push(source);
    recorder.record(changeOf(all, source, sources.length * 1000));
    recorder.close();
  });
  return { sources, recorder, initial };
}
function paste(html: string) {
  editor.view.pasteHTML(html, { type: "paste", isTrusted: true, clipboardData: { getData: () => html } } as unknown as ClipboardEvent);
}
const outline = () => editor.getJSON().content!.map((node) => node.type === "table"
  ? `table:${(node.attrs!.rows as string[][]).map((row) => row.join("|")).join("/")}`
  : `${node.type}:${(node.content ?? []).map((part) => ("text" in part ? part.text : "")).join("")}`);

async function expectReplay({ recorder, initial }: ReturnType<typeof open>, version: 4 | 5) {
  expect(recorder.intact).toBe(true);
  const built = (await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
  }))!;
  const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(version));
  expect(replay).toMatchObject({ ok: true, canonicalDocument: new TextDecoder().decode(built.document) });
  const final = version === 5 ? tiptapToCanonicalV5(editor.getJSON()) : tiptapToCanonicalV4(editor.getJSON());
  expect(final.ok && final.doc).toEqual(JSON.parse(new TextDecoder().decode(built.document)));
}

const PASTED = ["heading:Naslov", "paragraph:Prije tablice.", "table:Grad|Broj/Prvi|1", "paragraph:Između.", "table:A|B/C|D", "paragraph:Poslije."];

describe("pasting text with tables", () => {
  it.each([4, 5] as const)("keeps the text around every table, in order, as one recorded paste on v%i", async (version) => {
    const opened = open(version);
    const before = editor.getJSON();
    paste(WORD);
    expect(outline()).toEqual(PASTED);
    expect(editor.getJSON().content![1]!.content![1]).toEqual({ type: "text", text: "tablice", marks: [{ type: "bold" }] });
    expect(opened.sources).toEqual(["paste"]);
    const after = editor.getJSON();
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.getJSON()).toEqual(after);
    await expectReplay(opened, version);
  });

  // The places a caret can stand in a real work; the evidence of a paste is written relative to its neighbours.
  it.each(["start", "middle", "end", "last"] as const)("loses no text and replays when the caret is at the %s", async (place) => {
    const opened = open(4, FIXTURE_V4);
    const count = editor.state.doc.childCount;
    const text = editor.state.doc.firstChild!;
    editor.commands.setTextSelection({ start: 1, middle: 5, end: 1 + text.content.size, last: editor.state.doc.content.size - 1 }[place]);
    const written = editor.getText();
    paste(WORD);
    const all = outline();
    expect(all.filter((line) => line.startsWith("table:"))).toHaveLength(3);
    for (const part of ["Naslov", "Prije tablice.", "Između.", "Poslije."]) expect(all.join("\n")).toContain(part);
    expect(editor.state.doc.childCount).toBeGreaterThan(count + 3);
    expect(editor.getText().replace(/\s/gu, "").length).toBeGreaterThan(written.replace(/\s/gu, "").length);
    expect(opened.sources).toEqual(["paste"]);
    await expectReplay(opened, 4);
  });

  it("takes the caption of a web table as its title", () => {
    open(4);
    paste(WEB);
    expect(outline()).toEqual(["heading:Naslov", "paragraph:Prije tablice.", "table:Grad|Broj/Prvi|1", "paragraph:Poslije."]);
    expect(editor.getJSON().content![2]!.attrs!.title).toBe("Popis gradova");
  });

  it("keeps the words of two lines in a cell apart", () => {
    open(4);
    paste("<table><tr><td>Prvi<br>Drugi</td><td><p>Treći</p><p>Četv<b>rti</b></p></td></tr></table>");
    expect(outline()).toContain("table:Prvi Drugi|Treći Četvrti");
  });

  it("keeps the cells as text when the document cannot hold the table", () => {
    open(4);
    paste(`<p>Prije.</p><table><tr><td>jedan</td></tr><tr><td>stupac</td></tr></table><table><tr><td>${"x".repeat(1001)}</td><td>dugo</td></tr></table>`);
    expect(outline().some((line) => line.startsWith("table:"))).toBe(false);
    for (const part of ["Prije.", "jedan", "stupac", "x".repeat(1001), "dugo"]) expect(editor.getText()).toContain(part);
  });

  it("keeps image descriptions in place when the host reads a standalone table directly", () => {
    const html = cells([
      ['<img src="file:///C:/Temp/clip_image001.png" alt="Kotač mlina">', "1"],
      ['Prije<img alt="Graf  &amp;  &lt;b&gt;">između<img>poslije', '<img aria-label="Skica">'],
    ]);
    const body = new DOMParser().parseFromString(html, "text/html").body;
    const table = onlyTable(body)!;
    expect(rowsOfTable(table)).toEqual([
      ["[Slika nije umetnuta – Kotač mlina]", "1"],
      ["Prije[Slika nije umetnuta – Graf & <b>]između[Slika nije umetnuta]poslije", "[Slika nije umetnuta – Skica]"],
    ]);
    expect(table.querySelectorAll("img")).toHaveLength(4);
  });

  it.each([4, 5] as const)("records the standalone table and its picture marker together on v%i", async (version) => {
    const opened = open(version);
    const before = editor.getJSON();
    paste(cells([['<img src="file:///C:/Temp/clip_image001.png" alt="Kotač mlina">', "Mlin"]]));
    expect(outline()).toContain("table:[Slika nije umetnuta – Kotač mlina]|Mlin");
    expect(opened.sources).toEqual(["paste"]);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    expect(editor.commands.redo()).toBe(true);
    await expectReplay(opened, version);
  });

  it("counts the marker towards the cell limit and keeps it as text on overflow", () => {
    const marker = "[Slika nije umetnuta – 🌊]";
    const prefix = "a".repeat(MAX_TABLE_CELL_CODE_POINTS - [...marker].length);
    const html = (text: string) => cells([[text + '<img alt="🌊">', "Susjed"]]);
    const valid = (fields: Record<string, unknown>) => validBlockAtom("table", fields) !== null;
    expect(pastedTables(html(prefix), valid)).toContain('data-atom="table"');
    const overflow = pastedTables(html(prefix + "b"), valid);
    expect(overflow).not.toContain("data-atom");
    expect(overflow).not.toContain("<img");
    expect(overflow).toContain(prefix + "b" + marker);
    expect(overflow).toContain("Susjed");
  });

  it("says in the cell that a Word picture did not come along", () => {
    open(4);
    paste(`<p class="MsoNormal">Prije.</p>${cells([['<img src="file:///a.png" alt="Graf">', "1"]])}`);
    expect(outline()).toEqual(["paragraph:Prije.", "table:[Slika nije umetnuta – Graf]|1"]);
  });

  it("leaves the editor's own clipboard and pages without a table alone, and takes no block out of a Word cell", () => {
    const own = '<div data-atom="table" data-fields="{}"><table><tr><td>a</td><td>b</td></tr></table></div>';
    expect(pastedTables(own, () => true)).toBe(own);
    expect(pastedTables("<p>a</p>", () => true)).toBe("<p>a</p>");
    open(4);
    paste(`<p class="MsoNormal">Prije.</p>${cells([['<span data-atom="image">a</span>', "b"]])}`);
    expect(outline()).toEqual(["paragraph:Prije.", "table:a|b"]);
  });
});

describe("HTML ranges pasted into existing cells", () => {
  it("reads a range as plain data and never passes clipboard markup to a browser parser", () => {
    const parse = vi.spyOn(DOMParser.prototype, "parseFromString");
    const html = vi.spyOn(Element.prototype, "innerHTML", "set");
    try {
      expect(htmlCellRange("<table><tfoot><tr><td>End</td></tr></tfoot><tbody><tr><td>A &amp; B</td></tr></tbody></table>"))
        .toEqual([["A & B"], ["End"]]);
      expect(parse).not.toHaveBeenCalled();
      expect(html).not.toHaveBeenCalled();
    } finally {
      parse.mockRestore();
      html.mockRestore();
    }
  });

  it("keeps a Word column including an empty middle and final row", () => {
    const html = cells([["Top"], ["&nbsp;"], ["<b>Bottom</b><br>line"], [""]]);
    expect(htmlCellRange(`<html><body><!--StartFragment-->${html}<!--EndFragment--></body></html>`))
      .toEqual([["Top"], [""], ["Bottom line"], [""]]);
  });

  it("keeps headers, interior blanks and trailing cells in their Excel positions", () => {
    expect(htmlCellRange(`<style>.xl1{color:red}</style><table>
      <tr><th>Grad</th><th>Broj</th><th></th></tr>
      <tr><td></td><td></td><td></td></tr>
      <tr><td class="xl1">A &amp; B</td><td x:num="12.5">12,5</td><td></td></tr></table>`))
      .toEqual([["Grad", "Broj", ""], ["", "", ""], ["A & B", "12,5", ""]]);
  });

  it("keeps a picture marker as text and leaves the document alone", () => {
    const before = document.body.innerHTML;
    expect(htmlCellRange(cells([['Prije<img src="file:///C:/Temp/image.png" alt="Mlin">poslije']])))
      .toEqual([["Prije[Slika nije umetnuta – Mlin]poslije"]]);
    expect(document.body.innerHTML).toBe(before);
  });

  it.each([
    `</TeMpLaTe >${cells([["A"]])}`, `${cells([["A"]])}</template/>`, cells([["<template>Other</template>"]]),
    cells([['<iframe src="https://invalid.example/frame"></iframe>']]),
    "<table></table>", cells([["", "&nbsp;"], ["", ""]]), "Top<br>Bottom", WORD, WEB, cells([["A"], ["B", "C"]]), cells([[cells([["nested"]])]]),
    cells([["a"]]) + cells([["b"]]), cells([["a"]]) + "after", "<table><tr></tr></table>",
    '<table><tr><td colspan="2">A</td></tr></table>', '<table><tr><td rowspan="0">A</td></tr></table>',
    cells([["ok", "<script>unsafe()</script>"]]), cells([["ok", '<span data-atom="image">x</span>']]),
    cells([["ok", "a\u200bb"]]), cells([["ok", "a\0b"]]),
  ])("rejects an ambiguous or unsafe rectangle as a whole (case %#)", html => {
    expect(htmlCellRange(html)).toBeNull();
  });

  it("limits the whole rectangle and counts Unicode code points in each cell", () => {
    const edge = "🌊".repeat(MAX_TABLE_CELL_CODE_POINTS);
    expect(htmlCellRange(cells([["", edge]]))).toEqual([["", edge]]);
    expect(htmlCellRange(cells([["", edge + "a"]]))).toBeNull();
    const row = (n: number) => `<table><tr>${"<td></td>".repeat(n)}</tr></table>`;
    expect(htmlCellRange(row(MAX_TABLE_CELLS + 1))).toBeNull();
    expect(htmlCellRange(" ".repeat(2_000_000) + cells([["a"]]))).toBeNull();
  });
});
