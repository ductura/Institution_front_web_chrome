// @vitest-environment jsdom
// "Označi mjesto" (Svi alati) only marks where the student stands, as the sample's `bookmark` does (tools.js): it must never take text
// out of the work. It used to select the paragraph and run "Odloži", which moves the text out. Invented text.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { bookmarkPlace } from "@/components/editor/commands/palette-sample-a";
import { createEditorExtensionsV3 } from "@/editor";

import { ToolbarBookmarks } from "../toolbar/ToolbarBookmarks";
import { loadBookmarks } from "../toolbar/bookmarks";
import { toolbarBehaviourHr as t } from "../toolbar/messages.hr";
import { TextMenu } from "./TextMenu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const rect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
for (const proto of [Range.prototype, Element.prototype] as { getClientRects: unknown; getBoundingClientRect: unknown }[]) {
  proto.getClientRects ??= () => [rect()] as unknown as DOMRectList;
  proto.getBoundingClientRect ??= rect;
}

const WORK = "00000000-0000-4000-8000-0000000000e9";
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const TEXTS = ["Prvi odlomak o vrtu.", "Drugi odlomak o vrtu."];
const toast = vi.fn();
let editor: Editor;
let root: Root;
afterEach(() => { act(() => root.unmount()); editor.destroy(); document.body.innerHTML = ""; localStorage.clear(); toast.mockClear(); });

async function mount(editable = true) {
  editor = new Editor({ element: document.body.appendChild(document.createElement("div")), editable, extensions: createEditorExtensionsV3(), content: {
    type: "doc", content: TEXTS.map((text, i) => ({ type: "paragraph", attrs: { nodeId: id(i + 1) }, content: [{ type: "text", text }] })) } });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  await act(async () => { root.render(createElement("div", null,
    createElement(TextMenu, { editor, workId: WORK, version: 3 }), createElement(ToolbarBookmarks, { editor, work: WORK, toast }))); });
}
const select = (from: number, to = from) => act(async () => { editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to))); });
const paragraphs = () => editor.state.doc.content.content.map((node) => node.textContent);

describe("Označi mjesto", () => {
  it.each([["the cursor", 25, 25, 2], ["a selected word", 2, 6, 1], ["a selection over two paragraphs", 3, 30, 1]])(
    "keeps every word of the work and marks the paragraph, with %s", async (_what, from, to, block) => {
      await mount();
      await select(from, to);
      let answered = false;
      await act(async () => { answered = bookmarkPlace(editor); });
      expect(paragraphs()).toEqual(TEXTS);
      expect(answered).toBe(true);
      expect(loadBookmarks(WORK, localStorage).map((mark) => mark.block)).toEqual([id(block)]);
      expect(JSON.stringify({ ...localStorage })).not.toContain("left.stash");
      expect(toast.mock.calls).toEqual([[t.markAdded]]);
      expect(editor.can().undo()).toBe(false);
    });

  it("does nothing in a read-only work", async () => {
    await mount(false);
    await act(async () => { expect(bookmarkPlace(editor)).toBe(false); });
    expect(loadBookmarks(WORK, localStorage)).toEqual([]);
    expect(paragraphs()).toEqual(TEXTS);
  });
});