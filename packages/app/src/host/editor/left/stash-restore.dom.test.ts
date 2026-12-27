// @vitest-environment jsdom
// ED-POB-84: "Vrati u tekst" gives paragraphs back as paragraphs and typed tags as typed, and its undo puts the piece
// back on the list. Invented texts only.
import { webcrypto } from "node:crypto";

import { Editor, type JSONContent } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";

import { originOfChange } from "@/components/editor/origin/origin-tracker";
import { createEditorExtensionsV4, NO_OBSERVATION, sourceOfChange } from "@/editor";

import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/schema";
import { revisionZeroDocumentV4 } from "../../../../../editor-core/src/document/document/revision-zero";
import type { JcsJsonValue } from "../../../../../editor-core/src/document/forensics/jcs";
import { createBrowserAcademicReplayer } from "../../../../../editor-core/src/document/forensics/replay/edit-steps-versioned-browser-replayer";
import { replayEvidenceSegmentsV2 } from "../../../../../editor-core/src/document/forensics/evidence-replay-v2";
import { changeOf, EvidenceRecorder } from "../../../../../editor-core/src/editor/capture";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { canonicalToTiptapV4, tiptapToCanonicalV4 } from "../../../../../editor-core/src/editor/interop-v4";
import { MAX_STASH, parseStash, storageKey, type StashItem } from "./left-model";
import { restoreFromStash } from "./stash-restore";
import { keepStashText } from "./use-left";

// The page of these tests has no Web Crypto; the evidence is hashed with Node's.
if (!globalThis.crypto?.subtle) vi.stubGlobal("crypto", webcrypto);
// jsdom measures nothing; ProseMirror asks where the text stands to scroll to it once the editor has the focus.
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

const KEY = storageKey("stash", "w");
const item: StashItem = { id: "a", text: "Prvi odlomak.\nDrugi odlomak.", at: "t" };
const other: StashItem = { id: "b", text: "Drugi isječak.", at: "t" };
const para = (text: string): JSONContent => ({ type: "paragraph", ...(text === "" ? {} : { content: [{ type: "text", text }] }) });

let editor: Editor;
let seen: Transaction[] = [];
function open(content: JSONContent[], at: number, items: readonly StashItem[] = [item, other]) {
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV4(), content: { type: "doc", content } });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  editor.commands.setTextSelection(at);
  seen = [];
  editor.on("transaction", ({ transaction }) => { if (transaction.docChanged) seen.push(transaction); });
  localStorage.setItem(KEY, JSON.stringify(items));
}
const listed = () => parseStash(JSON.parse(localStorage.getItem(KEY) ?? "[]")).map(({ id }) => id);
/** The blocks as "type:text", the inner ones after their own block. */
const blocks = () => {
  const out: string[] = [];
  editor.state.doc.descendants((node) => { if (node.isTextblock) out.push(`${node.type.name}:${node.textContent}`); });
  return out;
};
const type = (text: string) => editor.view.dispatch(editor.state.tr.insertText(text));
afterEach(() => { editor.destroy(); document.body.replaceChildren(); localStorage.clear(); });

describe("the text \"Vrati\" puts back", () => {
  it("is a paragraph for each paragraph set aside, with no kind of origin", () => {
    open([para("Uvod.")], 6);
    expect(restoreFromStash(editor, "w", { ...item, text: "Prvi odlomak.\n\nDrugi odlomak." })).toBe(true);
    expect(blocks()).toEqual(["paragraph:Uvod.Prvi odlomak.", "paragraph:", "paragraph:Drugi odlomak."]);
    editor.state.doc.check();
    const ids = editor.getJSON().content!.map((node) => node.attrs?.nodeId as string);
    expect(new Set(ids).size).toBe(3);
    expect(sourceOfChange(seen, NO_OBSERVATION)).toBe("unattributed");
    expect(originOfChange(seen, sourceOfChange(seen, NO_OBSERVATION))).toBe("unknown_input");
  });

  it("splits the paragraph the caret stands in", () => {
    open([para("Prije poslije.")], 7);
    restoreFromStash(editor, "w", { ...item, text: "A\nB " });
    expect(blocks()).toEqual(["paragraph:Prije A", "paragraph:B poslije."]);
  });

  it.each(["piše <b>ovo</b> tu", "<p>", "AT&amp;T", "a < b", "<b>A</b>\n<img src=x onerror=y>"])("is literal: %s", (text) => {
    open([para("")], 1);
    expect(restoreFromStash(editor, "w", { ...item, text })).toBe(true);
    expect(blocks()).toEqual(text.split("\n").map((line) => `paragraph:${line}`));
    expect(JSON.stringify(editor.getJSON())).not.toContain('"marks"');
  });

  it("keeps the lines in the one block of code", () => {
    open([{ type: "codeBlock", content: [{ type: "text", text: "x" }] }], 2);
    restoreFromStash(editor, "w", item);
    expect(blocks()).toEqual([`codeBlock:x${item.text}`]);
  });

  it("stays inside a box, and in place of a selected table leaves a valid work", () => {
    open([{ type: "box", attrs: { kind: "lemma" }, content: [para("A ")] }], 4);
    restoreFromStash(editor, "w", item);
    editor.state.doc.check();
    expect(editor.state.doc.firstChild!.type.name).toBe("box");
    expect(editor.state.doc.firstChild!.childCount).toBe(2);
    for (const text of [item.text, other.text]) {
      editor.destroy();
      open([para("Uvod.")], 6);
      editor.commands.insertTable({ rows: [["1"]] });
      let at = 0;
      editor.state.doc.forEach((node, pos) => { if (node.type.name === "table") at = pos; });
      editor.commands.setNodeSelection(at);
      restoreFromStash(editor, "w", { ...item, text });
      editor.state.doc.check();
      expect(blocks().join("|")).toContain(text.split("\n").map((line) => `paragraph:${line}`).join("|"));
    }
  });

  it("stays on the list when the work cannot be changed", () => {
    open([para("Uvod.")], 6);
    editor.setEditable(false);
    expect(restoreFromStash(editor, "w", item)).toBe(false);
    expect(blocks()).toEqual(["paragraph:Uvod."]);
    expect(listed()).toEqual(["a", "b"]);
  });
});

it("is recorded as three changes that replay to the same work: the text put back, its undo and its redo", async () => {
  const initial = { ...revisionZeroDocumentV4(), nodes: [{ type: "paragraph", id: "aaaaaaaa-aaaa-4aaa-8aaa-000000000001", children: [{ type: "text", text: "Prije poslije.", marks: [] }] }] } as unknown as CanonicalDocumentV4;
  const recorder = new EvidenceRecorder(undefined, 4);
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: canonicalToTiptapV4(initial) as JSONContent,
  });
  let clock = 0;
  editor.on("transaction", ({ transaction, appendedTransactions }) => {
    if (!transaction.docChanged) return;
    recorder.record(changeOf([transaction, ...appendedTransactions], "unattributed", clock += 1000));
    recorder.close();
  });
  editor.commands.setTextSelection(7);
  localStorage.setItem(KEY, JSON.stringify([item]));
  restoreFromStash(editor, "w", item);
  editor.commands.undo();
  editor.commands.redo();
  expect(blocks()).toEqual(["paragraph:Prije Prvi odlomak.", "paragraph:Drugi odlomak.poslije."]);
  const built = (await recorder.takeSegment({
    documentId: "rad", sessionId: "sesija", segmentId: "segment", evidenceProfileId: "profil", sequenceFrom: 1, predecessorSegmentHash: null,
  }))!;
  expect(built.segment.events).toHaveLength(3);
  const replay = await replayEvidenceSegmentsV2(initial as unknown as JcsJsonValue, [built.segment], createBrowserAcademicReplayer(4));
  const now = tiptapToCanonicalV4(editor.getJSON());
  expect(replay.ok && JSON.parse(replay.canonicalDocument)).toEqual(now.ok && now.doc);
});

describe("the undo of \"Vrati\"", () => {
  it("puts the piece back on the list and the redo takes it off, each time once", () => {
    open([para("Uvod.")], 6);
    type(" Riječ. ");
    restoreFromStash(editor, "w", item);
    expect(listed()).toEqual(["b"]);
    for (let i = 0; i < 2; i += 1) {
      editor.commands.undo();
      // One step of its own: what was typed just before it stays.
      expect(blocks()).toEqual(["paragraph:Uvod. Riječ. "]);
      expect(listed()).toEqual(["a", "b"]);
      editor.commands.redo();
      expect(blocks()).toEqual(["paragraph:Uvod. Riječ. Prvi odlomak.", "paragraph:Drugi odlomak."]);
      expect(listed()).toEqual(["b"]);
    }
  });

  it("comes only with its own step, not with the undo of what was typed after or before it", () => {
    open([para("Uvod.")], 6);
    type(" Riječ. ");
    restoreFromStash(editor, "w", item);
    editor.commands.setTextSelection(1);
    type("X");
    editor.commands.undo();
    expect(listed()).toEqual(["b"]);
    editor.commands.undo();
    expect(listed()).toEqual(["a", "b"]);
    editor.commands.undo();
    expect(listed()).toEqual(["a", "b"]);
    editor.commands.redo();
    expect(listed()).toEqual(["a", "b"]);
    editor.commands.redo();
    expect(listed()).toEqual(["b"]);
  });

  it("follows two pieces apart", () => {
    open([para("")], 1);
    restoreFromStash(editor, "w", item);
    restoreFromStash(editor, "w", other);
    expect(listed()).toEqual([]);
    editor.commands.undo();
    expect(listed()).toEqual(["b"]);
    editor.commands.undo();
    expect(listed()).toEqual(["a", "b"]);
  });

  it("leaves the piece on the list once something else was written instead of the redo", () => {
    open([para("Uvod.")], 6);
    restoreFromStash(editor, "w", item);
    editor.commands.undo();
    type("X");
    editor.commands.undo();
    editor.commands.redo();
    expect(listed()).toEqual(["a", "b"]);
  });

  it("still knows its step after a long history has let go of the oldest ones", () => {
    open([para("Uvod.")], 6);
    const step = (n: number) => { for (let i = 0; i < n; i += 1) editor.view.dispatch(editor.state.tr.insertText("x", 1).setTime(i * 10_000)); };
    step(60);
    restoreFromStash(editor, "w", item);
    step(65);
    for (let i = 0; i < 65; i += 1) editor.commands.undo();
    expect(listed()).toEqual(["b"]);
    editor.commands.undo();
    expect(listed()).toEqual(["a", "b"]);
  });

  it("drops no piece from a list that was filled up since", () => {
    const full = Array.from({ length: MAX_STASH }, (_, i) => ({ id: String(i), text: `Isječak ${i}`, at: "t" }));
    open([para("Uvod.")], 6, full);
    restoreFromStash(editor, "w", full[0]!);
    expect(keepStashText("w", "Novi isječak")).toBe("kept");
    editor.commands.undo();
    expect(listed()).toHaveLength(MAX_STASH + 1);
    expect(listed()).toEqual(expect.arrayContaining(full.map(({ id }) => id)));
    expect(keepStashText("w", "Još jedan")).toBe("full");
  });
});
