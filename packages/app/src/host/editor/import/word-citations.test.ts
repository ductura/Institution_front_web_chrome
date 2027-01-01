// @vitest-environment jsdom
// ED-POB-34: where the citations of a Word file go, which sources are added, and that the signed record plays them back.
import { Editor } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV5 } from "@/client/replay-record/replay-steps";
import type { DocxReview } from "@/client/import";
import { REVISION_ZERO_V5_JCS, revisionZeroDocumentV5 } from "@/domain/document/revision-zero";
import { canonicalToTiptapV5, createEditorExtensionsV5, EvidenceRecorder, NO_OBSERVATION, recordWithSource, tiptapToCanonicalV5 } from "@/editor";

import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { editorContent } from "./import-model";
import { insertImported } from "./insert-imported";
import { ARTICLE, block, BOOK, CITED_BODY, SHOWN } from "./word-citations.fixture";
import { citedContent, offerSources, placeCitations, settleSources } from "./word-citations";

type Content = DocxReview["content"];
const text = (value: string, ...marks: string[]) => ({ type: "text", text: value, marks: [...marks, "imported"] });
const cite = (sourceId: string, more: object = {}) => ({ type: "citation", sourceId, ...more });
const doc = (...paragraphs: unknown[][]) => ({ schemaVersion: 5, sources: [BOOK, ARTICLE],
  nodes: paragraphs.map((children, n) => ({ type: "paragraph", id: `00000000-0000-4000-8000-00000000000${n}`, children })) }) as unknown as Content;

describe("placeCitations", () => {
  it("puts both citations of the server's example where the text shows them", () => {
    const placed = placeCitations([block("Uvod."), block(SHOWN)], CITED_BODY.content);
    expect([...placed.blocks.keys()]).toEqual([1]);
    expect(placed.blocks.get(1)!.map((piece) => piece.type === "text" ? piece.text : piece.sourceId))
      .toEqual(["Šume su stare ", BOOK.id, ", a rijeke još starije ", ARTICLE.id, "."]);
    expect(placed).toMatchObject({ placed: 2, unplaced: 0, sources: [{ id: BOOK.id }, { id: ARTICLE.id }] });
  });

  it.each([
    ["a word that differs", "Šume su mlade (Šumić 2019, 12), a rijeke još starije (Rijekić 2021)."],
    ["a citation of somebody else", "Šume su stare (Gorić 1999), a rijeke još starije (Rijekić 2021)."],
    ["nothing shown for a citation", "Šume su stare , a rijeke još starije (Rijekić 2021)."],
    ["much more text than a citation has", `Šume su stare (Šumić 2019 ${"i još ".repeat(60)}), a rijeke još starije (Rijekić 2021).`],
  ])("leaves the paragraph as text with %s", (_name, shown) => {
    expect(placeCitations([block(shown)], CITED_BODY.content)).toMatchObject({ blocks: new Map(), sources: [], placed: 0, unplaced: 2 });
  });

  it("never turns a heading into a citation", () => {
    expect(placeCitations([{ type: "heading", level: 1, children: [{ type: "text", text: SHOWN, marks: [] }] }], CITED_BODY.content).placed).toBe(0);
  });

  it("reads numbers, a title without an author, spaces, line breaks and composed letters alike", () => {
    const content = doc([text("Prvo"), text(" dio "), cite(BOOK.id), cite(ARTICLE.id), text(" kraj.")]);
    for (const shown of ["Prvo dio [1], kraj.", "Prvo dio [1,2] kraj.", "Prvo\ndio (Ogledna knjiga, b. d.)  kraj.", "Prvo dio (S\u030cumic\u0301) kraj."]) {
      expect(placeCitations([block(shown)], content).placed, shown).toBe(shown.includes("],") ? 0 : 2);
    }
  });

  it("finds a citation alone in its paragraph and at both ends of one", () => {
    expect(placeCitations([block("(Šumić 2019)")], doc([cite(BOOK.id)])).placed).toBe(1);
    const both = [cite(BOOK.id), text(" tvrdi "), cite(ARTICLE.id)];
    expect(placeCitations([block("Šumić (2019) tvrdi (Rijekić 2021)")], doc(both)).placed).toBe(2);
    // The second paragraph could be the lone citation too, so neither is guessed.
    expect(placeCitations([block("(Šumić 2019)"), block("Šumić (2019) tvrdi (Rijekić 2021)")], doc([cite(BOOK.id)], both))).toMatchObject({ placed: 0, unplaced: 3 });
  });

  it("pairs equal paragraphs in order, and leaves them all when one of them is missing", () => {
    const content = doc([text("Isto "), cite(BOOK.id, { locator: "1" })], [text("Isto "), cite(BOOK.id, { locator: "2" })]);
    const both = placeCitations([block("Isto (Šumić 2019, 1)"), block("Isto (Šumić 2019, 2)")], content);
    expect([...both.blocks.values()].map((pieces) => (pieces[1] as { locator: string }).locator)).toEqual(["1", "2"]);
    expect(placeCitations([block("Isto (Šumić 2019, 1)")], content)).toMatchObject({ placed: 0, unplaced: 2 });
  });

  it("gives a paragraph that fits two sources to neither", () => {
    const content = doc([text("Vidi "), cite(BOOK.id)], [text("Vidi "), cite(ARTICLE.id)]);
    expect(placeCitations([block("Vidi [1]"), block("Vidi [2]")], content)).toMatchObject({ placed: 0, unplaced: 2 });
  });

  it("keeps bold and italic text and leaves the rest of the look out, as the import does", () => {
    const pieces = placeCitations([block("Važno (Šumić)")], doc([text("Važno", "bold", "underline"), text(" "), cite(BOOK.id)])).blocks.get(0)!;
    expect(citedContent(pieces, new Map([[BOOK.id, "novi"]]))).toEqual([
      { type: "text", text: "Važno", marks: [{ type: "bold" }] }, { type: "text", text: " " }, { type: "citation", attrs: { sourceId: "novi" } },
    ]);
  });
});

describe("the sources", () => {
  const sources = placeCitations([block(SHOWN)], CITED_BODY.content).sources;
  const other = { id: "o-1", type: "article", title: "Drugačiji naslov", doi: "https://doi.org/10.1234/OGLED.1" };
  const alike = { id: "o-2", type: "book", title: "Ogledna knjiga o sumama", year: 2019 };

  it("offers a link for the same DOI and for a like title and year, and is sure only of the DOI", () => {
    const offers = offerSources(sources, [alike], [other]);
    expect(offers.map(({ same, twin, certain }) => [same, twin?.id, certain])).toEqual([[null, "o-2", false], [null, "o-1", true]]);
  });

  it("creates only what is nowhere, and points a linked citation at the record as it is", () => {
    const offers = offerSources(sources, [alike], [other]);
    const linked = settleSources(offers, new Set([ARTICLE.id]), [alike], [other]);
    expect(linked.create.map(({ id }) => id)).toEqual([BOOK.id]);
    expect(linked.added).toEqual([BOOK, other]);
    expect(linked.target.get(ARTICLE.id)).toBe("o-1");
  });

  it("never writes a source again that is under the same id, in the work or on the account", () => {
    const edited = { ...BOOK, title: "Ispravljen naslov" };
    for (const [own, held] of [[[edited], []], [[], [edited]], [[edited], [BOOK]]] as [Record<string, unknown>[], Record<string, unknown>[]][]) {
      const offers = offerSources(sources, own, held);
      expect(offers[0]).toMatchObject({ same: edited, twin: null });
      const settled = settleSources(offers, new Set(), own, held);
      expect(settled.create.map(({ id }) => id)).toEqual([ARTICLE.id]);
      expect(settled.added).toEqual(own.length ? [ARTICLE] : [edited, ARTICLE]);
    }
  });

  it("points the further sources of one citation at their records too", () => {
    const pieces = [cite(BOOK.id, { locator: "3", locatorKind: "page", also: [{ sourceId: ARTICLE.id, prefix: "usp." }] })] as never;
    expect(citedContent(pieces, new Map([[BOOK.id, "a"], [ARTICLE.id, "b"]]))).toEqual([
      { type: "citation", attrs: { sourceId: "a", locator: "3", locatorKind: "page", also: [{ sourceId: "b", prefix: "usp." }] } }]);
  });
});

describe("in the signed writing record", () => {
  const open: Editor[] = [];
  afterEach(() => { for (const editor of open.splice(0)) editor.destroy(); });

  it.each([false, true])("enters with its sources as one step that undo takes back and replay plays (work with text: %s)", async (started) => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV5(), enableCoreExtensions: V4_CORE_EXTENSIONS,
      content: canonicalToTiptapV5(revisionZeroDocumentV5()) as object });
    open.push(editor);
    const recorder = new EvidenceRecorder(undefined, 5);
    let at = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => { recordWithSource(recorder, [transaction, ...appendedTransactions], NO_OBSERVATION, at++); });
    if (started) editor.view.dispatch(editor.state.tr.insertText("Prije.", 1));
    const before = editor.state.doc;

    const blocks = [block("Uvod."), block(SHOWN)];
    const { blocks: cited } = placeCitations(blocks, CITED_BODY.content);
    const same = new Map([[BOOK.id, BOOK.id], [ARTICLE.id, ARTICLE.id]]);
    const content = editorContent(blocks).map((item, index) => cited.has(index) ? { ...item, content: citedContent(cited.get(index)!, same) } : item);
    expect(insertImported(editor, content, [BOOK, ARTICLE])).toBe(true);
    const after = editor.state.doc;
    expect(after.childCount).toBe(started ? 3 : 2);
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(before)).toBe(true);
    expect(editor.state.doc.attrs.sources).toEqual([]);
    expect(editor.commands.redo()).toBe(true);
    expect(editor.state.doc.eq(after)).toBe(true);

    const saved = tiptapToCanonicalV5(editor.getJSON());
    if (!saved.ok) throw new Error(JSON.stringify(saved.errors));
    expect(saved.doc.sources).toEqual([BOOK, ARTICLE]);
    expect(saved.doc.nodes.at(-1)).toMatchObject({ children: [{ text: "Šume su stare " }, { type: "citation", sourceId: BOOK.id, locator: "12", locatorKind: "page" },
      { text: ", a rijeke još starije " }, { type: "citation", sourceId: ARTICLE.id }, { text: "." }] });

    recorder.close();
    const built = await recorder.takeSegment({ documentId: "rad", sessionId: "sesija", segmentId: "odsjecak", evidenceProfileId: "standard-v1", sequenceFrom: 1, predecessorSegmentHash: null });
    if (!built) throw new Error("Missing import record");
    const player = await buildReplayPlayer({ startDocument: REVISION_ZERO_V5_JCS, segments: [new TextDecoder().decode(built.bytes)],
      head: { segmentCount: 1, segmentHash: built.sha256 }, resumeDocuments: {} }, createBrowserReplayStepsV5());
    if (!player.ok) throw new Error(player.reason);
    expect(player.documentAt(player.total)).toEqual(editor.getJSON());
  });
});
