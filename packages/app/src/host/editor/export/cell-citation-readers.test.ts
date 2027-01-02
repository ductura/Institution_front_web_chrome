// @vitest-environment jsdom
// Contract v5 §2.38 (R-79): every reader and export of a work shows the citation after the text of a table cell.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { citingInline, replayBlocks } from "@/components/replay/replay-view";
import { citedIn } from "@/components/student/Submission";
import { canonicalToTiptapV5 } from "@/editor/interop-v4";
import type { CanonicalDocumentV5 } from "../../../../../editor-core/src/document/document/schema";
import { validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4";
import { SheetBlock } from "../../shared/work-paper/SheetBlock";
import { versionText } from "../../student/time-machine/model";
import { studioSources } from "../../teacher/n06/studio-sources";
import { sourceUses } from "../../teacher/n09/event-facts";
import { paragraphLinks } from "../../teacher/n09/paragraph-links";
import { documentBlocks } from "../../teacher/submissions/model";
import { referencesOf } from "../../teacher/submissions/v4-view/references";
import V4Blocks from "../../teacher/submissions/v4-view/V4Blocks";
import { sourcesOf } from "../../teacher/work-digest/model";
import { footnoteList } from "../bibliography/student/footnote-list";
import { literatureOf } from "../bibliography/teacher/literature-model";
import { citationStyleOf, footnoteStyle } from "../citation-styles/catalog";
import { buildTei } from "../ogl-alati/tei";
import { buildTex } from "../stem/latex";
import { texCitationsOf } from "../stem/latex-export-menu";
import { exportLocalDocx, exportLocalPrint, type LocalExportInput } from "./local-export";
import { readZip } from "./local-lekta.mjs";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const book = (n: number, family: string) => ({ id: id(n), type: "book", authors: [{ kind: "person", family, given: "Ana" }], year: 2019, title: `Ogledna knjiga ${n}`, place: "Zagreb", publisher: "Naklada Proba" });
const cite = (n: number, locator?: string) => ({ type: "citation", sourceId: id(n), ...(locator ? { locator } : {}) });
const SOURCES = [book(901, "Prva"), book(902, "Druga"), book(903, "Treća"), book(904, "Nenavedena")];
const TABLE = {
  type: "table", id: id(2), header: true, stripes: false, landscape: false,
  rows: [["Mjera", "Iznos"], ["Skupno", ""], ["Red", ""]],
  merges: [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }],
  cellCitations: [
    { row: 0, column: 1, sourceId: id(902) },
    { row: 1, column: 0, sourceId: id(903), locator: "12" },
    { row: 2, column: 1, sourceId: id(902), locator: "4" },
  ],
};
const { cellCitations: _, ...BARE } = TABLE;
const work = (table: object = TABLE, sources: object[] = SOURCES): CanonicalDocumentV5 => {
  const checked = validateDocumentV5({ schemaVersion: 5, sources, nodes: [
    { type: "paragraph", id: id(1), children: [{ type: "text", text: "Prije", marks: [] }, cite(901)] },
    table,
    { type: "paragraph", id: id(3), children: [{ type: "text", text: "Poslije", marks: [] }, cite(902, "7")] },
  ] });
  if (!checked.ok) throw new Error(JSON.stringify(checked.errors));
  return checked.doc as CanonicalDocumentV5;
};
const DOC = work();
const NOTES = { style: footnoteStyle(), footnotes: true };
const cellsOf = (html: string) => {
  const host = document.createElement("div");
  host.innerHTML = html;
  return [...host.querySelectorAll("th,td")].map((cell) => cell.textContent);
};
const shownBlocks = (doc: CanonicalDocumentV5) => {
  const view = documentBlocks(JSON.stringify(doc));
  if (view.kind !== "v4") throw new Error(view.kind);
  return view.document;
};

describe("the citation of a table cell in the teacher's reading", () => {
  it("stands in its own cell, a joined, an empty and a header cell included", () => {
    const cells = cellsOf(renderToStaticMarkup(createElement(V4Blocks, { document: shownBlocks(DOC) })));
    expect(cells).toEqual(["Mjera", "Iznos (Druga, 2019)", "Skupno (Treća, 2019: 12)", "", "Red", "(Druga, 2019: 4)"]);
  });

  it("puts its source in the literature, and numbers it at the place of the table", () => {
    expect(referencesOf(DOC as never).literature).toHaveLength(3);
    const labels = [...referencesOf(DOC as never, { style: citationStyleOf("ieee")!, footnotes: false }).citations.values()];
    expect(labels.map((label) => /^\[(\d)/u.exec(label)?.[1])).toEqual(["1", "2", "3", "2", "2"]);
  });

  it("names the work in full in the cell in the footnote system, and makes no note of it", () => {
    const seen = referencesOf(DOC as never, NOTES);
    const bare = referencesOf(work(BARE) as never, NOTES);
    expect(seen.footnotes).toHaveLength(2);
    expect(seen.footnotes).toEqual(bare.footnotes);
    expect([...seen.citations.values()]).toContain("(Treća, Ana (2019) Ogledna knjiga 903. Zagreb: Naklada Proba, str. 12)");
    expect([seen.literature.length, bare.literature.length]).toEqual([3, 2]);
  });

  it("says a source that is not in the list is missing, and keeps the table", () => {
    const loose = { ...DOC, sources: DOC.sources.filter((source) => source.id !== id(903)) };
    expect([...referencesOf(loose as never).citations.values()].filter((label) => label.includes("Treća"))).toEqual([]);
    expect(renderToStaticMarkup(createElement(V4Blocks, { document: loose as never }))).toContain("Skupno");
  });

  it("names every source of one citation", () => {
    const both = work({ ...TABLE, cellCitations: [{ row: 2, column: 1, sourceId: id(902), also: [{ sourceId: id(903) }] }] });
    const html = renderToStaticMarkup(createElement(V4Blocks, { document: shownBlocks(both) }));
    expect(cellsOf(html)[5]).toMatch(/Ogledna knjiga 902.*Ogledna knjiga 903/u);
    expect(referencesOf(both as never, NOTES).footnotes).toHaveLength(2);
  });
});

describe("the citation of a table cell in the exports", () => {
  const citations = texCitationsOf(citationStyleOf("ieee")!, DOC.sources as never);
  const input: LocalExportInput = { doc: DOC, title: "Ogledni rad", citations, read: async () => { throw new Error("no attachment here"); } };

  it("is in the cells of Word and of print", async () => {
    const out = await exportLocalDocx(input);
    if (!out.ok) throw new Error(out.reason);
    const entries = await readZip(new Uint8Array(await out.blob.arrayBuffer()));
    const word = new DOMParser().parseFromString(new TextDecoder().decode(entries.find((entry) => entry.name === "word/document.xml")!.data), "application/xml");
    const cells = [...word.getElementsByTagName("w:tc")].map((cell) => cell.textContent);
    expect(cells[1]).toMatch(/^Iznos \[2\]$/u);
    expect(cells.find((cell) => cell!.startsWith("Skupno"))).toMatch(/^Skupno \[3.*12\]$/u);
    const print = await exportLocalPrint(input);
    if (!print.ok) throw new Error(print.reason);
    const printed = cellsOf(print.html);
    expect(printed[1]).toMatch(/^Iznos \[2\]$/u);
    expect(printed[2]).toMatch(/^Skupno \[3.*12\]$/u);
  });

  it("is in the cells of LaTeX and of TEI, and its source in their lists", () => {
    const tex = buildTex(DOC as never, { title: "Ogledni rad", citations });
    expect(tex).toMatch(/Iznos[^&\n]*(\\cite|\[2\])/u);
    const tei = new DOMParser().parseFromString(buildTei(DOC, "Ogledni rad", new Map()), "application/xml");
    expect(tei.querySelector("parsererror")).toBeNull();
    expect([...tei.querySelectorAll("cell")].map((cell) => cell.querySelector("ref") !== null)).toEqual([false, true, true, false, true]);
    expect(tei.querySelectorAll("listBibl bibl, listBibl biblStruct")).toHaveLength(3);
  });
});

describe("the citation of a table cell in the counts and the replay", () => {
  const json = canonicalToTiptapV5(DOC);
  const blocks = replayBlocks(json)!;
  const finished = { nodes: blocks, sources: DOC.sources };

  it("is counted wherever the sources of a work are", () => {
    expect([...literatureOf(DOC).cites]).toEqual([[id(901), 1], [id(902), 3], [id(903), 1]]);
    expect(studioSources(DOC).map((source) => source.blocks)).toEqual([[id(1)], [id(2), id(3)], [id(2)], []]);
    expect(sourcesOf(DOC as never)).toEqual({ citations: 5, cited: 3, listed: 4, open: 0 });
    expect(citedIn(DOC)).toBe(3);
  });

  it("keeps the notes of the student's list as they were", () => {
    const list = footnoteList(json, footnoteStyle());
    if (list.kind !== "notes") throw new Error(list.kind);
    expect(list.notes).toHaveLength(2);
    expect(list.notes.map((note) => note.text).join()).not.toContain("903");
  });

  it("is read from the table of a saved version", () => {
    const read = versionText(JSON.stringify(DOC));
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.blocks.find((block) => block.text.startsWith("Skupno"))?.text).toMatch(/Treća.*12/u);
  });

  it("is a use of the source at the table, with its links, and is drawn on the sheet", () => {
    expect(citingInline(blocks[1]!)).toHaveLength(3);
    expect(sourceUses(finished, new Map()).map((use) => [use.sourceId, use.paragraphs.map((at) => at.ordinal)]))
      .toEqual([[id(901), [1]], [id(902), [2, 3]], [id(903), [2]]]);
    expect(paragraphLinks({ ...finished, id: id(2), complete: true })!.citations.map((own) => own.title))
      .toEqual(["Ogledna knjiga 902", "Ogledna knjiga 903", "Ogledna knjiga 902"]);
    const html = renderToStaticMarkup(createElement(SheetBlock, { node: blocks[1]!, focus: null, edit: null, origins: null, pasteNow: false, sources: DOC.sources } as never));
    expect(cellsOf(html)[2]).toMatch(/^Skupno\s*.*Treća/u);
  });

  it("changes nothing in a table without one", () => {
    const bare = work(BARE);
    expect(citingInline(replayBlocks(canonicalToTiptapV5(bare))![1]!)).toEqual([]);
    expect(cellsOf(renderToStaticMarkup(createElement(V4Blocks, { document: shownBlocks(bare) })))).toEqual(["Mjera", "Iznos", "Skupno", "", "Red", ""]);
  });
});
