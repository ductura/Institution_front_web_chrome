// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { redoDepth, undoDepth } from "@tiptap/pm/history";
import { afterEach, expect, it, vi } from "vitest";

import { readReviewDoc } from "@/components/editor/review/model";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { jumpToChangedBlock, pairChanges } from "./next-submitted-change";

const jump = "[data-submitted-change-jump]";
const paragraph = (id: number, text: string) => ({
  type: "paragraph", attrs: { nodeId: `00000000-0000-4000-8000-00000000000${id}` }, content: [{ type: "text", text }],
});
const made: Editor[] = [];
afterEach(() => { while (made.length) made.pop()!.destroy(); document.body.replaceChildren(); vi.useRealTimers(); });

function work() {
  const editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), extensions: createEditorExtensionsV4(),
    enableCoreExtensions: V4_CORE_EXTENSIONS,
    content: { type: "doc", content: [paragraph(1, "Novi uvod."), paragraph(3, "Dodatak.")] },
  });
  made.push(editor);
  return editor;
}

it("marks only the changed or added destination, without exporting it or making an undo step", () => {
  const editor = work();
  const baseline = editor.schema.nodeFromJSON({ type: "doc", content: [paragraph(1, "Uvod."), paragraph(2, "Nestalo.")] });
  const doc = editor.state.doc;
  const html = editor.getHTML();
  const changes = pairChanges(readReviewDoc(baseline), readReviewDoc(doc));
  expect(changes.map((change) => change.after)).toEqual(["Novi uvod.", "Dodatak.", ""]);
  expect(changes[2]!.block).toBeNull();
  for (const change of changes.slice(0, 2)) {
    jumpToChangedBlock(editor, change.block!);
    expect(editor.view.dom.querySelectorAll(jump)).toHaveLength(1);
    expect(editor.view.dom.querySelector(jump)?.textContent).toBe(change.after);
    expect(editor.state.doc).toBe(doc);
    expect(editor.getHTML()).toBe(html);
    expect([undoDepth(editor.state), redoDepth(editor.state)]).toEqual([0, 0]);
  }
});

it("clears on typing and never restores the highlight on undo or redo", () => {
  const editor = work();
  const before = editor.getJSON();
  jumpToChangedBlock(editor, readReviewDoc(editor.state.doc).blocks[1]!);
  expect(editor.view.dom.querySelector(jump)).not.toBeNull();
  editor.commands.insertContent("Opis. ");
  expect(editor.view.dom.querySelector(jump)).toBeNull();
  expect(editor.commands.undo()).toBe(true);
  expect(editor.getJSON()).toEqual(before);
  expect(editor.view.dom.querySelector(jump)).toBeNull();
  expect(editor.commands.redo()).toBe(true);
  expect(editor.view.dom.querySelector(jump)).toBeNull();
});

it("expires 1.7 seconds after the last jump, even when no animation runs", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const editor = work();
  const doc = editor.state.doc;
  const blocks = readReviewDoc(doc).blocks;
  jumpToChangedBlock(editor, blocks[0]!);
  vi.advanceTimersByTime(1000);
  jumpToChangedBlock(editor, blocks[1]!);
  vi.advanceTimersByTime(1699);
  expect(editor.view.dom.querySelector(jump)?.textContent).toBe("Dodatak.");
  vi.advanceTimersByTime(1);
  expect(editor.view.dom.querySelector(jump)).toBeNull();
  expect(editor.state.doc).toBe(doc);
  expect(undoDepth(editor.state)).toBe(0);
});

it("cancels the pending expiry when the editor closes", () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const editor = work();
  jumpToChangedBlock(editor, readReviewDoc(editor.state.doc).blocks[0]!);
  expect(editor.view.dom.querySelector(jump)).not.toBeNull();
  const dispatch = vi.spyOn(editor.view, "dispatch");
  editor.destroy();
  made.pop();
  dispatch.mockClear();
  vi.advanceTimersByTime(2000);
  expect(dispatch).not.toHaveBeenCalled();
});
