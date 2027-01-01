// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { ImportPreview } from "../../../../../../src/client/import.ts";
import { createEditorExtensionsV3 } from "../../../../../editor-core/src/editor/schema";
import { WordComments } from "./WordComments";
import { wordCommentsHr as t } from "./word-comments.messages.hr";
import { insertedNodeIds, readWordComments, saveWordComments, wordCommentRange } from "./word-comments-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
let editor: Editor | null = null;
afterEach(() => {
  act(() => root?.unmount());
  editor?.destroy();
  document.body.innerHTML = "";
  localStorage.clear();
});

const open = (text: string) => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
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
