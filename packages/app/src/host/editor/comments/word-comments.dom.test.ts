// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { ImportPreview } from "../../../../../../src/client/import.ts";
import { createEditorExtensionsV3, createEditorExtensionsV5 } from "../../../../../editor-core/src/editor/schema";
import { WordComments } from "./WordComments";
import { wordCommentsHr as t } from "./word-comments.messages.hr";
import { followWordImports, insertedNodeIds, presentWordImports, readWordComments, saveWordComments, wordCommentRange } from "./word-comments-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => {
  act(() => root?.unmount());
  editor?.destroy();
  document.body.innerHTML = "";
  localStorage.clear();
});

const open = (text: string, extensions = createEditorExtensionsV3()) => new Editor({ element: document.createElement("div"), extensions,
  content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] } });

const preview = {
  importId: "uvoz-1", fileName: "rad.docx",
  comments: [
    { block: 0, quote: "tvrdnja", text: "Dodaj izvor.", shortened: false },
    { block: null, quote: null, text: "Provjeri zaglavlje.", shortened: false },
  ],
  commentsUnread: [{ reason: "resolved", count: 1 }],
} as unknown as ImportPreview;

it("shows two imported comments as tasks with their place and keeps what was solved", () => {
  editor = open("Ogledna tvrdnja bez izvora.");
  expect(saveWordComments("rad-1", preview, [null])).toBe(true);
  saveWordComments("rad-1", preview, [null]);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(WordComments, { editor: editor!, documentId: "rad-1" })));

  expect(host.querySelectorAll("li")).toHaveLength(2);
  expect(host.textContent).toContain(t.unread.resolved(1));
  // A header comment with no quote has nowhere to jump.
  expect(host.querySelectorAll("li button")).toHaveLength(1);
  act(() => host.querySelector<HTMLButtonElement>("li button")!.click());
  const { from, to } = editor.state.selection;
  expect(editor.state.doc.textBetween(from, to)).toBe("tvrdnja");

  act(() => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  expect(readWordComments("rad-1")[0]!.comments.map((comment) => comment.done)).toEqual([true, false]);
  expect(host.textContent).toContain(t.open(1, 2));
});

it("says nothing about a place that is gone and ignores a broken store", () => {
  editor = open("Drugi tekst.");
  expect(wordCommentRange(editor.state.doc, { nodeId: "nema", quote: "tvrdnja" })).toBeNull();
  expect(insertedNodeIds(editor.state.doc, editor.state.doc, 2)).toEqual([]);
  localStorage.setItem("ductura.word-comments.rad-1", "{");
  expect(readWordComments("rad-1")).toEqual([]);
});

it("hides the list of an undone import and brings it back on redo", () => {
  editor = open("Moj tekst.");
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(WordComments, { editor: editor!, documentId: "rad-1" })));
  const before = editor.state.doc;
  act(() => { editor!.commands.insertContentAt(editor!.state.doc.content.size, [{ type: "paragraph", content: [{ type: "text", text: "Uvezena tvrdnja." }] }]); });
  act(() => { saveWordComments("rad-1", preview, insertedNodeIds(before, editor!.state.doc, 1)); });
  expect(host.querySelectorAll("li")).toHaveLength(2);
  act(() => { editor!.commands.undo(); });
  expect(host.querySelectorAll("li")).toHaveLength(0);
  act(() => { editor!.commands.redo(); });
  expect(host.querySelectorAll("li")).toHaveLength(2);
});

it("says when a solved comment cannot be saved", () => {
  editor = open("Ogledna tvrdnja bez izvora.");
  saveWordComments("rad-1", preview, [null]);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(WordComments, { editor: editor!, documentId: "rad-1" })));
  const full = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("full"); });
  act(() => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
  expect(host.textContent).toContain(t.unsaved);
  full.mockRestore();
});

it("keeps the comments after the whole text is cut and pasted back", () => {
  editor = open("Moj tekst.");
  const end = () => editor!.state.doc.content.size;
  const add = () => {
    const before = editor!.state.doc;
    editor!.commands.insertContentAt(end(), [{ type: "paragraph", content: [{ type: "text", text: "Uvezena tvrdnja." }] }]);
    return insertedNodeIds(before, editor!.state.doc, 1);
  };
  saveWordComments("rad-1", preview, add());
  saveWordComments("rad-1", { ...preview, importId: "uvoz-2" }, add());
  const shown = () => presentWordImports(editor!.state.doc, readWordComments("rad-1")).map((item) => item.importId);
  // The same file twice: dropping the second one must not be hidden by the quote in the first.
  const second = editor.state.doc.lastChild!;
  editor.commands.deleteRange({ from: end() - second.nodeSize, to: end() });
  expect(shown()).toEqual(["uvoz-1"]);

  const slice = editor.state.doc.content.toJSON() as { attrs?: unknown }[];
  editor.commands.selectAll();
  editor.commands.deleteSelection();
  expect(shown()).toEqual([]);
  editor.commands.insertContent(slice.map(({ attrs: _old, ...node }) => node));
  expect(shown()).toEqual(["uvoz-1", "uvoz-2"]);
});

const importOne = (importId = "uvoz-1") => {
  const before = editor!.state.doc;
  editor!.commands.insertContentAt(before.content.size, [{ type: "paragraph", content: [{ type: "text", text: "Uvezena tvrdnja." }] }]);
  saveWordComments("rad-1", { ...preview, importId }, insertedNodeIds(before, editor!.state.doc, 1));
};
const listed = () => presentWordImports(editor!.state.doc, readWordComments("rad-1")).length;
const rewriteQuote = () => {
  const range = wordCommentRange(editor!.state.doc, { nodeId: null, quote: "tvrdnja" })!;
  editor!.commands.insertContentAt(range, "izjava");
};
const mount = () => {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  followWordImports("rad-1", editor!); // FollowWordImports does this in the app.
  act(() => root!.render(h(WordComments, { editor: editor!, documentId: "rad-1" })));
  return host;
};

it("keeps the comments of an imported paragraph put in a box, also after its quote is rewritten", async () => {
  editor = open("Moj tekst.", createEditorExtensionsV5());
  importOne();
  editor.commands.setTextSelection(editor.state.doc.content.size - 2);
  expect(editor.commands.wrapBox("definition" as never)).toBe(true);
  expect(editor.state.doc.lastChild!.type.name).not.toBe("paragraph");
  await Promise.resolve();
  rewriteQuote();
  expect(listed()).toBe(1);
});

it("keeps pasted-back comments after their quote is rewritten, and through undo", async () => {
  editor = open("Moj tekst.");
  importOne();
  const host = mount();
  const slice = editor.state.doc.content.toJSON() as { attrs?: unknown }[];
  act(() => { editor!.commands.selectAll(); editor!.commands.deleteSelection(); });
  act(() => { editor!.commands.insertContent(slice.map(({ attrs: _old, ...node }) => node)); });
  await act(async () => {});
  act(() => rewriteQuote());
  expect(listed()).toBe(1);
  expect(host.querySelectorAll("li")).toHaveLength(2);
  // The comment follows the new block, not a quote that is gone.
  expect(wordCommentRange(editor.state.doc, readWordComments("rad-1")[0]!.comments[0]!)).not.toBeNull();
  act(() => { while (editor!.can().undo()) editor!.commands.undo(); });
  expect(listed()).toBe(0);
});

it("does not show the comments twice after undo and a second import of the same file", async () => {
  editor = open("Moj tekst.");
  followWordImports("rad-1", editor);
  importOne();
  await Promise.resolve();
  while (editor.can().undo()) editor.commands.undo();
  await Promise.resolve();
  importOne("uvoz-2");
  await Promise.resolve();
  expect(listed()).toBe(1);
});
