// @vitest-environment jsdom
// ED-KRUG-01: what the ring offers for a place, the one command behind each tool, and the preview that never enters the
// text, the work record or undo. Every text here is invented.
import { Editor, type JSONContent } from "@tiptap/core";
import { AllSelection, type Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/index";
import { revisionZeroDocumentV4 } from "../../../../../editor-core/src/document/document/revision-zero";
import { replayEvidenceSegmentsV2 } from "../../../../../editor-core/src/document/forensics/evidence-replay-v2";
import { createBrowserAcademicReplayer } from "../../../../../editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import { changeOf, EvidenceRecorder } from "../../../../../editor-core/src/editor/capture";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV4, tiptapToCanonicalV4, tiptapToCanonicalV5, type TiptapDocumentJSONV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { CONVERT_EVENT } from "../convert/ask-to-convert";
import { exportLocalDocx } from "../export/local-export";
import { readZip } from "../export/local-lekta.mjs";
import { buildPrintHtml } from "../export/local-print";
import { texCitationsOf } from "../stem/latex-export-menu";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { offerSlashCommands } from "../slash-commands";
import { trackUsedCell } from "../table/table-edit";
import { offerToolbarAction, TOOLBAR_PALETTE_EVENT } from "../toolbar/palette-request";
import { ringPreview } from "./ring-preview";
import { applyCellTool, applyTool, cellTools, insertRingTable, ringTools } from "./ring-tools";

// jsdom's own copy makes objects of another realm, which the validator does not take for plain ones.
globalThis.structuredClone = ((value: unknown) => JSON.parse(JSON.stringify(value))) as never;
const rects = () => ({ length: 0, item: () => null, [Symbol.iterator]: function* () {} });
Range.prototype.getClientRects = rects as never;
Range.prototype.getBoundingClientRect = (() => ({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0 })) as never;

const V4 = { version: 4, underline: true };
const FIRST = "Prva rečenica o vrtu.";
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const text = (value: string, ...marks: object[]) => ({ type: "text", text: value, ...(marks.length > 0 && { marks }) });
const block = (type: string, n: number, ...content: object[]) => ({ type, attrs: { nodeId: id(n), ...(type === "heading" && { level: 1 }) }, content });
const two = () => block("paragraph", 1, text(`${FIRST} Druga rečenica o vrtu.`));

let editor: Editor;
afterEach(() => { editor.destroy(); document.body.replaceChildren(); });
function open(content: JSONContent[] | JSONContent, caret: number | { from: number; to: number } = 3, v4: boolean | 5 = true): Editor {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    ...(v4 && { enableCoreExtensions: V4_CORE_EXTENSIONS }),
    extensions: v4 === 5 ? createEditorExtensionsV5() : v4 ? createEditorExtensionsV4() : createEditorExtensionsV3(),
    content: Array.isArray(content) ? { type: "doc", content } : content,
  });
  editor.commands.setTextSelection(caret);
  return editor;
}
const ids = (work = V4 as { version: number | undefined; underline: boolean }) => ringTools(editor, work)?.items.map((item) => item.id) ?? null;
const sub = (tool: string) => ringTools(editor, V4)?.items.find((item) => item.id === tool)?.items?.map((item) => item.id);
const item = (name: string) => ringTools(editor, V4)!.items.flatMap((one) => one.items ?? [one]).find((one) => one.id === name)!;
const apply = (name: string) => applyTool(editor, V4, ringTools(editor, V4)!.range, item(name));

describe("the tools the ring offers", () => {
  it("offers all six in the prototype's order, for the sentence with the caret", () => {
    open([two()]);
    expect(ids()).toEqual(["bold", "italic", "underline", "mark", "list", "heading"]);
    expect(ringTools(editor, V4)!.range).toEqual({ from: 1, to: 1 + FIRST.length });
    expect(sub("mark")).toEqual(["#f7dd6b", "#b9e2b0", "#b5d5f2", "#f3bfd2", "no-mark"]);
    expect(sub("list")).toEqual(["bullets", "numbers", "no-list"]);
    expect(sub("heading")).toEqual(["h1", "h2", "h3", "text"]);
    // The caret stays a caret.
    expect(editor.state.selection.empty).toBe(true);
  });

  it("leaves out what this work cannot store, and keeps the order of the rest", () => {
    open([two()]);
    expect(ids({ version: 4, underline: false })).toEqual(["bold", "italic", "mark", "list", "heading"]);
    expect(ids({ version: undefined, underline: true })).not.toContain("mark");
    editor.destroy();
    open([two()], 3, false);
    expect(ids({ version: 3, underline: true })).not.toContain("underline");
    expect(ids({ version: 3, underline: true })).not.toContain("mark");
  });

  it("gives no ring in code, over nothing but spaces or in a locked work", () => {
    open([block("codeBlock", 1, text("x = 1"))]);
    expect(ids()).toBeNull();
    editor.destroy();
    open([block("paragraph", 1, text("a   b"))], { from: 2, to: 4 });
    expect(ids()).toBeNull();
    editor.commands.setTextSelection({ from: 1, to: 2 });
    expect(ids()).not.toBeNull();
    editor.setEditable(false);
    expect(ids()).toBeNull();
  });

  it("does not offer a kind that would be refused or would lose something", () => {
    // A heading has no footnotes; "Pretvori u" in the right-click menu says so.
    open([block("paragraph", 1, text("Važna"), { type: "footnote", attrs: { text: "Ogledna bilješka" } }, text(" rečenica."))]);
    expect(ids()).toEqual(["bold", "italic", "underline", "mark", "list"]);
  });

  it("offers no block tools inside a box, and no colour in a heading", () => {
    open([{ type: "box", attrs: { nodeId: id(1), kind: "theorem" }, content: [block("paragraph", 2, text("Rečenica u okviru."))] }], 4);
    expect(ids()).toEqual(["bold", "italic", "underline", "mark"]);
    editor.destroy();
    open([block("heading", 1, text("Ogledni vrt"))]);
    expect(ids()).not.toContain("mark");
    expect(sub("list")).toEqual(["bullets", "numbers"]);
    expect(item("h1").checked).toBe(true);
  });
});

describe("the chosen tool", () => {
  it("is one transaction and one step of undo, and leaves the caret where it was", () => {
    open([two()], 5);
    editor.commands.insertContent("x");
    editor.commands.deleteRange({ from: 5, to: 6 });
    const before = editor.getJSON();
    const { anchor } = editor.state.selection;
    const seen: Transaction[] = [];
    editor.on("transaction", ({ transaction }) => { seen.push(transaction); });
    expect(apply("bold")).toBe(true);
    expect(seen.filter((tr) => tr.docChanged)).toHaveLength(1);
    expect(editor.getJSON().content![0]!.content![0]).toMatchObject({ text: FIRST, marks: [{ type: "bold" }] });
    expect([editor.state.selection.empty, editor.state.selection.anchor]).toEqual([true, anchor]);
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
    editor.commands.redo();
    expect(item("bold").checked).toBe(true);
    // Chosen again it takes the mark off.
    expect(apply("bold")).toBe(true);
    expect(editor.getJSON()).toEqual(before);
  });

  it("keeps the marked text marked, whichever way it was marked, and the whole work too", () => {
    open([two()]);
    editor.commands.setTextSelection({ from: 5, to: 2 });
    editor.view.dispatch(editor.state.tr.setSelection(editor.state.selection));
    const { anchor, head } = editor.state.selection;
    apply("italic");
    expect([editor.state.selection.anchor, editor.state.selection.head]).toEqual([anchor, head]);
    editor.view.dispatch(editor.state.tr.setSelection(new AllSelection(editor.state.doc)));
    apply("underline");
    expect(editor.state.selection).toBeInstanceOf(AllSelection);
  });

  it("asks the one place that converts for a list or a heading, and for nothing when it is that already", () => {
    open([two()]);
    const asked: unknown[] = [];
    editor.view.dom.addEventListener(CONVERT_EVENT, (event) => { asked.push((event as CustomEvent).detail); });
    for (const name of ["bullets", "h2", "text", "no-list"]) expect(apply(name)).toBe(true);
    expect(asked).toEqual(["bulletItem", "heading2"]);
  });

  it("checks again at the moment of choosing", () => {
    open([two()]);
    const { range } = ringTools(editor, V4)!;
    const bold = item("bold");
    const before = editor.getJSON();
    expect(applyTool(editor, { ...V4, version: undefined }, range, item("#f7dd6b"))).toBe(false);
    expect(applyTool(editor, V4, { from: range.from, to: range.to - 1 }, bold)).toBe(false);
    editor.setEditable(false);
    expect(applyTool(editor, V4, range, bold)).toBe(false);
    expect(editor.getJSON()).toEqual(before);
  });
});

describe("the preview", () => {
  it("draws every tool and takes it back without a transaction, a change of the text or a step of undo", () => {
    open([two()]);
    const preview = ringPreview(editor);
    const before = editor.getJSON();
    let transactions = 0;
    editor.on("transaction", () => { transactions += 1; });
    const { range, items } = ringTools(editor, V4)!;
    // An emptied style attribute is all that a drawn block leaves behind.
    const drawn = () => editor.view.dom.innerHTML.replaceAll(' style=""', "");
    const html = drawn();
    for (const one of items.flatMap((tool) => tool.items ?? [tool])) {
      preview.show(range, one);
      if (!one.checked) expect(drawn(), one.id).not.toBe(html);
      preview.show(range, null);
      expect(drawn(), one.id).toBe(html);
    }
    expect(transactions).toBe(0);
    expect(editor.getJSON()).toEqual(before);
    expect(editor.can().undo()).toBe(false);
    preview.remove();
  });
});

describe("the colours", () => {
  it.each(["#f7dd6b", "#b9e2b0", "#b5d5f2", "#f3bfd2"])("%s stays in the record, the replay, a reopened work and both exports; Bez boje takes it off", async (colour) => {
    const zero = revisionZeroDocumentV4();
    open(canonicalToTiptapV4(zero) as JSONContent, 1);
    const recorder = new EvidenceRecorder(undefined, 4);
    let at = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", at += 1000));
    });
    editor.view.dispatch(editor.state.tr.insertText(`${FIRST} Druga.`, 1));
    editor.commands.setTextSelection(4);
    expect(apply(colour)).toBe(true);
    const saved = tiptapToCanonicalV4(editor.getJSON() as TiptapDocumentJSONV4);
    if (!saved.ok) throw new Error(JSON.stringify(saved.errors));
    const doc = saved.doc;
    expect((doc.nodes[0] as { children: unknown[] }).children[0]).toEqual({ type: "text", text: FIRST, marks: [{ type: "highlight", color: colour }] });

    recorder.close();
    const built = (await recorder.takeSegment({ documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni", evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
    expect(built.eventCount).toBe(2);
    const replayed = await replayEvidenceSegmentsV2(zero as never, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toMatchObject({ ok: true });
    expect(replayed.ok && replayed.canonicalDocument).toContain(`"color":"${colour}"`);

    const input = { doc: doc as CanonicalDocumentV4, title: "Ogledni rad", citations: texCitationsOf(citationStyleOf(DEFAULT_STYLE_ID)!, []), read: async () => ({ kind: "missing" }) } as never;
    const docx = await exportLocalDocx(input);
    if (!docx.ok) throw new Error(docx.reason);
    const bytes = await new Promise<ArrayBuffer>((done) => { const reader = new FileReader(); reader.onload = () => done(reader.result as ArrayBuffer); reader.readAsArrayBuffer(docx.blob); });
    const body = new TextDecoder().decode((await readZip(new Uint8Array(bytes))).find((entry) => entry.name === "word/document.xml")!.data);
    expect(body).toContain(`w:fill="${colour.slice(1).toUpperCase()}"`);
    const print = await buildPrintHtml(input, "Ogledni rad");
    if (!print.ok) throw new Error("print");
    expect(print.html).toContain(`background:${colour}`);

    editor.destroy();
    open(canonicalToTiptapV4(doc) as JSONContent, 4);
    expect(item(colour).checked).toBe(true);
    expect(apply("no-mark")).toBe(true);
    expect(JSON.stringify(editor.getJSON())).not.toContain("highlight");
    editor.commands.undo();
    expect(item(colour).checked).toBe(true);
  });
});

describe("an empty line (ED-KRUG-02)", () => {
  const BEFORE = [block("paragraph", 1, text("Prije.")), block("paragraph", 2), block("paragraph", 3, text("Poslije."))];
  const LINE = 9;
  const withdraw: (() => void)[] = [];
  afterEach(() => { for (const take of withdraw.splice(0)) take(); });
  /** What the toolbar offers for this work. */
  function offers(image = () => {}, formula = true) {
    withdraw.push(offerSlashCommands(editor, { tablica: () => {}, slika: image }));
    if (formula) withdraw.push(offerToolbarAction("formula"));
  }
  const kinds = () => editor.getJSON().content!.map(({ type }) => type);

  it("offers a heading, a table, a picture, a formula and a list, in the prototype's order", () => {
    open(BEFORE, LINE);
    offers();
    expect(ids()).toEqual(["heading", "table", "image", "formula", "list", "table-grid"]);
    expect(ringTools(editor, V4)!.range).toEqual({ from: LINE, to: LINE });
    expect(sub("heading")).toEqual(["h1", "h2", "h3", "text"]);
    expect(sub("list")).toEqual(["bullets", "numbers", "no-list"]);
  });

  it("offers only what the toolbar offers, and nothing in a box, in code or in a locked work", () => {
    open(BEFORE, LINE);
    offers(undefined, false);
    expect(ids()).toEqual(["heading", "table", "image", "list", "table-grid"]);
    for (const take of withdraw.splice(0)) take();
    expect(ids()).toBeNull();
    offers();
    editor.setEditable(false);
    expect(ids()).toBeNull();
    editor.destroy();
    open([{ type: "box", attrs: { nodeId: id(1), kind: "theorem" }, content: [block("paragraph", 2)] }], 2);
    offers();
    expect(ids()).toBeNull();
    editor.destroy();
    open([block("codeBlock", 1)], 1);
    offers();
    expect(ids()).toBeNull();
  });

  it("checks the offer and the line again when inserting the chosen dimensions", () => {
    open(BEFORE, LINE);
    expect(insertRingTable(editor, 2, 4)).toBe(false);
    offers();
    editor.commands.setTextSelection(2);
    expect(insertRingTable(editor, 2, 4)).toBe(false);
    editor.commands.setTextSelection(LINE);
    const original = editor.state.doc;
    expect(insertRingTable(editor, 2, 4)).toBe(true);
    expect(editor.getJSON().content!.find(node => node.type === "table")!.attrs).toMatchObject({
      header: true, rows: Array(2).fill(["", "", "", ""]),
    });
    expect(editor.commands.undo()).toBe(true);
    expect(editor.state.doc.eq(original)).toBe(true);
  });

  it("puts a table in place of the line in one transaction and one step of undo, apart from the typing before it", () => {
    open(BEFORE, LINE);
    offers();
    editor.commands.insertContent("x");
    editor.commands.deleteRange({ from: LINE, to: LINE + 1 });
    const before = editor.getJSON();
    let changes = 0;
    editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) changes += 1; });
    expect(apply("table")).toBe(true);
    expect(changes).toBe(1);
    expect(kinds().filter((kind) => kind === "table")).toHaveLength(1);
    expect(editor.getJSON().content!.find(({ type }) => type === "table")!.attrs).toMatchObject({ header: true, rows: Array(3).fill(["", "", ""]) });
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  });

  it("asks the toolbar's own windows for a picture and a formula, and changes nothing itself", () => {
    open(BEFORE, LINE);
    const asked: string[] = [];
    offers(() => asked.push("image"));
    const answer = (event: Event) => { event.preventDefault(); asked.push((event as CustomEvent<string>).detail); };
    document.addEventListener(TOOLBAR_PALETTE_EVENT, answer);
    withdraw.push(() => document.removeEventListener(TOOLBAR_PALETTE_EVENT, answer));
    const before = editor.getJSON();
    expect(apply("image")).toBe(true);
    expect(apply("formula")).toBe(true);
    expect(asked).toEqual(["image", "formula"]);
    expect(editor.getJSON()).toEqual(before);
  });

  it("draws every tool without a transaction or a word in the text, and takes it back", () => {
    open(BEFORE, LINE);
    offers();
    const preview = ringPreview(editor);
    const before = editor.getJSON();
    let transactions = 0;
    editor.on("transaction", () => { transactions += 1; });
    const { range, items } = ringTools(editor, V4)!;
    const drawn = () => editor.view.dom.innerHTML.replaceAll(/ (style|class)=""/gu, "");
    const html = drawn();
    for (const one of items.flatMap((tool) => tool.items ?? [tool])) {
      preview.show(range, one);
      if (!one.checked) expect(drawn(), one.id).not.toBe(html);
      for (const ghost of editor.view.dom.querySelectorAll(".ring-ghost")) expect([ghost.getAttribute("aria-hidden"), ghost.getAttribute("contenteditable")]).toEqual(["true", "false"]);
      preview.show(range, null);
      expect(drawn(), one.id).toBe(html);
    }
    expect(transactions).toBe(0);
    expect(editor.getJSON()).toEqual(before);
    preview.remove();
  });

  it("draws the number the line would get in a list that goes on", () => {
    open([block("orderedItem", 1, text("Prva.")), block("paragraph", 2)], 8);
    offers();
    const preview = ringPreview(editor);
    preview.show(ringTools(editor, V4)!.range, item("numbers"));
    expect([...editor.view.dom.querySelectorAll("[data-number]")].map((el) => el.getAttribute("data-number"))).toEqual(["1.", "2."]);
    preview.remove();
  });

  it("the table from the ring is in the record and the replay, as the toolbar's own is", async () => {
    const zero = revisionZeroDocumentV4();
    open(canonicalToTiptapV4(zero) as JSONContent, 1);
    offers();
    const recorder = new EvidenceRecorder(undefined, 4);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const all = [transaction, ...appendedTransactions];
      if (all.some((tr) => tr.docChanged)) recorder.record(changeOf(all, "editor", 1000));
    });
    expect(apply("table")).toBe(true);
    const saved = tiptapToCanonicalV4(editor.getJSON() as TiptapDocumentJSONV4);
    expect(saved.ok).toBe(true);
    recorder.close();
    const built = (await recorder.takeSegment({ documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni", evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
    expect(built.eventCount).toBe(1);
    const replayed = await replayEvidenceSegmentsV2(zero as never, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toMatchObject({ ok: true });
    expect(replayed.ok && JSON.parse(replayed.canonicalDocument as string).nodes).toEqual(saved.ok && saved.doc.nodes);
  });
});

describe("a cell of a table (ED-KRUG-02)", () => {
  const ROWS = [["Gredica", "Prinos"], ["Uz potok", "340"], ["Uz brijeg", "210"]];
  const table = (rows = ROWS, more = {}) => ({ type: "table", attrs: { nodeId: id(2), rows, header: true, stripes: false, landscape: false, ...more } });
  const rows = () => { let found: unknown; editor.state.doc.descendants((node) => { if (node.type.name === "table") found = node.attrs.rows; }); return found; };
  let stop = () => {};
  afterEach(() => stop());
  const cell = (row: number, column: number) => editor.view.dom.querySelector<HTMLElement>(`.ProseMirror [data-row="${row}"][data-col="${column}"]`)!;
  /** The word "Prva" stays marked in the text while the cursor is in the cell. */
  const inCell = (row: number, column: number, atom: JSONContent = table()) => {
    open([two(), atom, block("paragraph", 3, text("Zadnji odlomak."))], { from: 1, to: 5 });
    stop = trackUsedCell(editor);
    cell(row, column).focus();
  };
  const names = () => cellTools(editor)?.items.flatMap((one) => [one.id, ...(one.items ?? []).map((in2) => `${one.id}>${in2.id}`)]) ?? null;
  const all = () => cellTools(editor)!.items.flatMap((one) => one.items ?? [one]);
  const choose = (name: string, opened = cellTools(editor)!) => applyCellTool(editor, opened, all().find((one) => one.id === name) ?? { id: name, label: "", sample: { text: "" } });

  it("offers a row, a column and Ukloni, without what the table would refuse", () => {
    inCell(1, 1);
    expect(names()).toEqual(["row-add", "column-add", "remove", "remove>row-remove", "remove>column-remove", "remove>table-remove"]);
    expect(cellTools(editor)!.items.map((one) => one.name ?? one.label)).toEqual(["Novi redak", "Novi stupac", "Ukloni"]);
    stop(); editor.destroy();
    inCell(0, 1, table([["Gredica", "Prinos"]]));
    expect(names()).toEqual(["row-add", "column-add", "remove", "remove>column-remove", "remove>table-remove"]);
    stop(); editor.destroy();
    inCell(0, 0, table([["Gredica"]]));
    expect(names()).toEqual(["row-add", "column-add", "table-remove"]);
    editor.setEditable(false);
    expect(names()).toBeNull();
  });

  it.each([
    ["row-add", [ROWS[0], ROWS[1], ["", ""], ROWS[2]], "Dodan je redak ispod 2. retka. Tablica ima 4 redaka i 2 stupaca."],
    ["column-add", [["Gredica", "Prinos", ""], ["Uz potok", "340", ""], ["Uz brijeg", "210", ""]], "Dodan je stupac desno od 2. stupca. Tablica ima 3 redaka i 3 stupaca."],
    ["row-remove", [ROWS[0], ROWS[2]], "Obrisan je 2. redak. Tablica ima 2 redaka i 2 stupaca."],
    ["column-remove", [["Gredica"], ["Uz potok"], ["Uz brijeg"]], "Obrisan je 2. stupac. Tablica ima 3 redaka i 1 stupaca."],
    ["table-remove", undefined, "Tablica je uklonjena."],
  ])("%s is one step of undo, for this table only, and leaves the marked word alone", (name, after, said) => {
    inCell(1, 1);
    const before = editor.getJSON();
    expect(choose(name)).toBe(said);
    expect(rows()).toEqual(after);
    expect(editor.getJSON().content!.filter((node) => node.type !== "table")).toEqual(before.content!.filter((node) => node.type !== "table"));
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  });

  it("a row under a merged cell goes under all of it", () => {
    inCell(1, 0, table(ROWS.map(([a, b], n) => [n === 2 ? "" : a!, b!]), { merges: [{ row: 1, column: 0, rowSpan: 2, columnSpan: 1 }] }));
    expect(choose("row-add")).toMatch(/^Dodan je redak ispod 3\. retka\./u);
    expect(rows()).toEqual([ROWS[0], ROWS[1], ["", "210"], ["", ""]]);
  });

  it.each([
    ["row-remove", 2, 1, { row: 0, column: 0, rowSpan: 2, columnSpan: 2 }],
    ["column-remove", 1, 1, { row: 0, column: 0, rowSpan: 3, columnSpan: 1 }],
  ])("%s of the last line, with a covered cell beside it, leaves the cursor in the merged cell", (name, row, column, merge) => {
    const covered = (r: number, c: number) => (r > 0 || c > 0) && r < merge.rowSpan && c < merge.columnSpan;
    inCell(row, column, table(ROWS.map((cells, r) => cells.map((one, c) => (covered(r, c) ? "" : one))), { merges: [merge] }));
    const before = editor.getJSON();
    expect(choose(name)).not.toBeNull();
    expect(cell(row - (name === "row-remove" ? 1 : 0), column - (name === "column-remove" ? 1 : 0))).toBeNull();
    expect(document.activeElement).toBe(cell(0, 0));
    editor.commands.undo();
    expect(editor.getJSON()).toEqual(before);
  });

  it("does nothing once the cursor is in another cell or out of the table", () => {
    inCell(1, 1);
    const opened = cellTools(editor)!;
    const before = editor.getJSON();
    cell(2, 1).focus();
    expect(choose("row-remove", opened)).toBeNull();
    cell(2, 1).blur();
    editor.commands.setTextSelection(3);
    expect(cellTools(editor)).toBeNull();
    expect(applyCellTool(editor, opened, { id: "row-remove", label: "", sample: { text: "" } })).toBeNull();
    expect(editor.getJSON()).toEqual(before);
  });

  it("previews, writes and undoes a whole column only on confirmed v5 tables", () => {
    const extra = { columnWidths: [80, 120], cellFills: [{ row: 1, column: 1, color: "#f2f2f2" }] };
    open([two(), table(ROWS, extra)], 3, 5);
    stop = trackUsedCell(editor);
    cell(1, 1).focus();
    const before = editor.getJSON();
    expect(cellTools(editor)?.items.map(i => i.id)).not.toContain("column-align");
    const tools = cellTools(editor, 5)!;
    const submenu = tools.items.find(i => i.name === "Poravnaj stupac")!.items!;
    const right = submenu.find(i => i.id === "align-right")!;
    expect(applyCellTool(editor, tools, right, 4)).toBeNull();
    const preview = ringPreview(editor);
    preview.show(tools.range, right, true);
    const ghost = editor.view.dom.querySelector<HTMLElement>('.ring-ghost [data-row="2"][data-col="1"]')!;
    expect(ghost.style.textAlign).toBe("right");
    expect(editor.getJSON()).toEqual(before);
    preview.remove();
    expect(applyCellTool(editor, tools, right, 5)).toBeTruthy();
    expect(cell(0, 1).style.textAlign).toBe("right");
    expect(cell(1, 1).style.backgroundColor).not.toBe("");
    expect(cell(2, 1).style.textAlign).toBe("right");
    expect(document.activeElement).toBe(cell(1, 1));
    expect(tiptapToCanonicalV5(editor.getJSON())).toMatchObject({ ok: true, doc: {
      nodes: [expect.anything(), { ...extra, rows: ROWS, columnAligns: ["left", "right"] }],
    } });
    expect(editor.commands.undo()).toBe(true);
    expect(editor.getJSON()).toEqual(before);
    expect(cell(1, 1).style.textAlign).toBe("");
  });

  it("uses the leading column of a merged cell and clears the last non-default alignment", () => {
    const merges = [{ row: 1, column: 0, rowSpan: 1, columnSpan: 2 }];
    open([two(), table([ROWS[0]!, ["Spojeno", ""], ROWS[2]!], { merges, columnAligns: ["center", "left"] })], 3, 5);
    stop = trackUsedCell(editor);
    cell(1, 0).focus();
    expect(cell(1, 0).style.textAlign).toBe("center");
    const tools = cellTools(editor, 5)!;
    const left = tools.items.flatMap(i => i.items ?? []).find(i => i.id === "align-left")!;
    expect(applyCellTool(editor, tools, left, 5)).toBeTruthy();
    expect(editor.state.doc.lastChild!.attrs.columnAligns).toBeNull();
    expect(editor.state.doc.lastChild!.attrs.merges).toEqual(merges);
    expect(tiptapToCanonicalV5(editor.getJSON()).ok).toBe(true);
  });

  it("draws every choice without a transaction, keeps the cursor in the real cell and takes the drawing back", () => {
    inCell(1, 1);
    const preview = ringPreview(editor);
    const [before, html] = [editor.getJSON(), editor.view.dom.innerHTML.replaceAll(/ (style|class)=""/gu, "")];
    let transactions = 0;
    editor.on("transaction", () => { transactions += 1; });
    const { range } = cellTools(editor)!;
    const drawn = Object.fromEntries(all().map((one) => {
      preview.show(range, one, true);
      const ghost = editor.view.dom.querySelector<HTMLElement>(".ring-ghost");
      const real = editor.view.dom.querySelector<HTMLElement>('[data-atom="table"]:not(.ring-ghost)')!;
      expect([real.style.opacity, document.activeElement === cell(1, 1)], one.id).toEqual(["0", true]);
      if (ghost) expect([ghost.getAttribute("aria-hidden"), ghost.hasAttribute("inert"), ghost.querySelectorAll("[contenteditable=true]").length]).toEqual(["true", true, 0]);
      const look = ghost && [ghost.querySelectorAll("tr").length, ghost.querySelectorAll("tr:first-child > *").length, ghost.querySelector("[data-ring-cell]")?.textContent ?? null];
      preview.show(range, null);
      expect(editor.view.dom.innerHTML.replaceAll(/ (style|class)=""/gu, ""), one.id).toBe(html);
      return [one.id, look];
    }));
    expect(drawn).toEqual({ "row-add": [4, 2, "340"], "column-add": [3, 3, "340"], "row-remove": [2, 2, null], "column-remove": [3, 1, null], "table-remove": null });
    expect([transactions, editor.getJSON()]).toEqual([0, before]);
    preview.remove();
  });

  it.each(["row-add", "column-add", "row-remove", "column-remove", "table-remove"])("%s is in the record and the replay", async (name) => {
    const zero = revisionZeroDocumentV4();
    open(canonicalToTiptapV4(zero) as JSONContent, 1);
    stop = trackUsedCell(editor);
    const recorder = new EvidenceRecorder(undefined, 4);
    let at = 0;
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      const steps = [transaction, ...appendedTransactions];
      if (steps.some((tr) => tr.docChanged)) recorder.record(changeOf(steps, "editor", at += 1000));
    });
    editor.commands.insertTable({ rows: ROWS, header: true });
    cell(1, 1).focus();
    expect(choose(name)).not.toBeNull();
    const saved = tiptapToCanonicalV4(editor.getJSON() as TiptapDocumentJSONV4);
    expect(saved.ok).toBe(true);
    recorder.close();
    const built = (await recorder.takeSegment({ documentId: "rad-izmisljeni", sessionId: "sesija-izmisljena", segmentId: "segment-izmisljeni", evidenceProfileId: "profil-izmisljeni", sequenceFrom: 1, predecessorSegmentHash: null }))!;
    expect(built.eventCount).toBe(2);
    const replayed = await replayEvidenceSegmentsV2(zero as never, [built.segment], createBrowserAcademicReplayer(4));
    expect(replayed).toMatchObject({ ok: true });
    expect(replayed.ok && JSON.parse(replayed.canonicalDocument as string).nodes).toEqual(saved.ok && saved.doc.nodes);
  });
});

describe("the preview when its place is gone", () => {
  it("is taken back with no place given, whatever tool was looked at", () => {
    open([two()]);
    const preview = ringPreview(editor);
    preview.show(ringTools(editor, V4)!.range, item("bold"));
    expect(editor.view.dom.querySelector('[style*="font-weight"]')).not.toBeNull();
    preview.show(null, item("bold"));
    expect(editor.view.dom.querySelector('[style*="font-weight"]')).toBeNull();
  });

  it("tells of a lock that comes without an event, and of nothing while the work can be written in", () => {
    open([two()]);
    let locked = 0;
    ringPreview(editor, () => { locked += 1; });
    editor.commands.setTextSelection(5);
    expect(locked).toBe(0);
    editor.setEditable(false, false);
    expect(locked).toBeGreaterThan(0);
  });
});

describe("the work's profile (ED-POB-103)", () => {
  it("goes with the tools of an empty line, and nothing is carried while it is unknown", () => {
    open([block("paragraph", 1)], 1);
    const withdraw = offerSlashCommands(editor, { tablica: () => {}, slika: () => {} });
    expect(ringTools(editor, V4)!.profileTools).toBeUndefined();
    expect(ringTools(editor, { ...V4, profileTools: ["formula"] })!.profileTools).toEqual(["formula"]);
    withdraw();
  });
});
