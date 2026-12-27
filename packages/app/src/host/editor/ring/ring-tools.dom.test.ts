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
import { canonicalToTiptapV4, tiptapToCanonicalV4, type TiptapDocumentJSONV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { createEditorExtensionsV3, createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { CONVERT_EVENT } from "../convert/ask-to-convert";
import { exportLocalDocx } from "../export/local-export";
import { readZip } from "../export/local-lekta.mjs";
import { buildPrintHtml } from "../export/local-print";
import { texCitationsOf } from "../stem/latex-export-menu";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../citation-styles/catalog";
import { ringPreview } from "./ring-preview";
import { applyTool, ringTools } from "./ring-tools";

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
function open(content: JSONContent[] | JSONContent, caret: number | { from: number; to: number } = 3, v4 = true): Editor {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")),
    ...(v4 && { enableCoreExtensions: V4_CORE_EXTENSIONS }),
    extensions: v4 ? createEditorExtensionsV4() : createEditorExtensionsV3(),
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

  it("gives no ring in code, on an empty line, over nothing but spaces or in a locked work", () => {
    open([block("codeBlock", 1, text("x = 1"))]);
    expect(ids()).toBeNull();
    editor.destroy();
    open([block("paragraph", 1)], 1);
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
