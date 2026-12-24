// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { nid } from "@/domain/document/fixture-v4";
import { createEditorExtensionsV4 } from "@/editor/schema";
import { canGoBack, canGoForward, goBack, goForward, jumpTo, recordJump } from "./jump-trail";

const p = (...content: object[]) => ({ type: "paragraph", content });
const text = (value: string) => ({ type: "text", text: value });
let editor: Editor;
beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (run: FrameRequestCallback) => { run(0); return 0; });
  editor = new Editor({
    element: document.createElement("div"),
    extensions: createEditorExtensionsV4(),
    content: { type: "doc", content: [
      p(text("Prvi "), { type: "crossReference", attrs: { targetId: nid("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa") } }, text(" kraj.")),
      p(text("Drugi odlomak.")), p(text("Treći odlomak.")),
    ] },
  });
});
afterEach(() => { editor.destroy(); vi.unstubAllGlobals(); });
const REF = 6;
const second = () => editor.state.doc.child(0).nodeSize + 1;

it("returns to the reference and forward again, with the caret behind the reference", () => {
  expect(canGoBack(editor)).toBe(false);
  expect(goBack(editor)).toBe(false);
  expect(jumpTo(editor, second(), REF)).toBe(true);
  expect(editor.state.selection.from).toBe(second());
  expect(goBack(editor)).toBe(true);
  expect(editor.state.selection).toMatchObject({ from: REF + 1, to: REF + 1 });
  expect([canGoBack(editor), canGoForward(editor)]).toEqual([false, true]);
  expect(goForward(editor)).toBe(true);
  expect(editor.state.selection.from).toBe(second());
  expect([canGoBack(editor), canGoForward(editor)]).toEqual([true, false]);
});

it("keeps the place while the text before it changes, and drops it when its text is deleted", () => {
  recordJump(editor, second() + 3);
  editor.view.dispatch(editor.state.tr.insertText("Uvodno: ", 1));
  goBack(editor);
  expect(editor.state.selection.from).toBe(second() + 3);
  recordJump(editor, second() + 3);
  editor.view.dispatch(editor.state.tr.delete(second() - 1, second() - 1 + editor.state.doc.child(1).nodeSize));
  expect(canGoBack(editor)).toBe(false);
});

it("a new jump ends the way forward", () => {
  jumpTo(editor, second(), REF);
  goBack(editor);
  recordJump(editor, 1);
  expect(canGoForward(editor)).toBe(false);
});
