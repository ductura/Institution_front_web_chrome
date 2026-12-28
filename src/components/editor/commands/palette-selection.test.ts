// @vitest-environment jsdom
// ED-CIJELI: the palette's Odloži, U fusnotu and Čisti tekst (prototype toolbar2.js CMD) go through the same doors as
// the selection bubble and the toolbar. Invented text.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { CLEAN_TOGGLE_EVENT } from "../../../../packages/app/src/host/editor/toolbar/clean-key";
import { SELECTION_ACTION_EVENT } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { offerDialog } from "./dialog-request";
import { paletteActions } from "./palette";

function editorWith(editable: boolean) {
  return new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), editable, content: {
    type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3" }, content: [{ type: "text", text: "Ogledni tekst o rijekama." }] },
    ] } });
}
const find = (editor: Editor, id: string) => paletteActions(editor as never, () => {}).find((a) => a.id === id);
function heard(name: string) {
  const got: unknown[] = [];
  const on = (event: Event) => { got.push((event as CustomEvent<unknown>).detail ?? true); event.preventDefault(); };
  document.addEventListener(name, on);
  return { got, stop: () => document.removeEventListener(name, on) };
}

afterEach(() => { vi.useRealTimers(); });

describe("palette selection actions and Čisti tekst (ED-CIJELI)", () => {
  it("offers Odloži and U fusnotu only with selected text, and asks the text's actions once the palette has closed", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    const asked = heard(SELECTION_ACTION_EVENT);
    expect(find(editor, "stash")?.disabled).toBe(true);
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 3, 12)));
    for (const [id, action] of [["stash", "stash"], ["cut", "cut"], ["toFootnote", "toFootnote"]] as const) {
      const item = find(editor, id)!;
      expect(item.disabled).toBe(false);
      item.run!();
      expect(asked.got).not.toContain(action);
      vi.runAllTimers();
      expect(asked.got).toContain(action);
    }
    asked.stop(); editor.destroy();
  });

  it("opens the sample's Spremi isječak window without a selection, only where the page offers it", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    const asked = heard("ductura:editor-dialog");
    expect(find(editor, "sample:stash")?.disabled).toBe(true);
    const withdraw = offerDialog("stash");
    const item = find(editor, "sample:stash")!;
    expect(item.disabled).toBeFalsy();
    item.run!();
    vi.runAllTimers();
    expect(asked.got).toEqual(["stash"]);
    withdraw(); asked.stop(); editor.destroy();
  });

  it("does not sort another multi-block selection while the palette is closing", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    editor.commands.setContent({
      type: "doc", content: ["Ž", "B", "A"].map((text, i) => ({
        type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb" + i }, content: [{ type: "text", text }],
      })),
    });
    const doc = editor.state.doc;
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, 1, 5)));
    const action = find(editor, "sortBlocksUp")!;
    expect(action.disabled).toBe(false);
    action.run!();
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(doc, 4, 8)));
    expect(find(editor, "sortBlocksUp")!.disabled).toBe(false);
    vi.runAllTimers();
    expect(editor.state.doc.eq(doc)).toBe(true);
    editor.destroy();
  });

  it("offers paragraph moves and the three case changes through the text's actions (ED-OGL-3)", () => {
    vi.useFakeTimers();
    const editor = editorWith(true);
    const asked = heard(SELECTION_ACTION_EVENT);
    expect(find(editor, "caseUp")?.disabled).toBe(true);
    expect(find(editor, "moveParagraphUp")?.disabled).toBe(false);
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 3, 12)));
    for (const id of ["caseUp", "caseLow", "caseFirst", "moveParagraphUp", "moveParagraphDown", "duplicateBlock", "removeBlock"]) {
      expect(find(editor, id)!.disabled).toBe(false);
      find(editor, id)!.run!();
    }
    vi.runAllTimers();
    expect(asked.got).toEqual(["caseUp", "caseLow", "caseFirst", "moveParagraphUp", "moveParagraphDown", "duplicateBlock", "removeBlock"]);
    asked.stop(); editor.destroy();
  });

  it("switches Čisti tekst through the page's event and hides it for a work that cannot be written in", () => {
    const clean = heard(CLEAN_TOGGLE_EVENT);
    const editor = editorWith(true);
    const item = find(editor, "cleanText")!;
    expect(item.hint).toBe("Ctrl+Alt+H");
    item.run!();
    expect(clean.got).toHaveLength(1);
    clean.stop(); editor.destroy();
    const locked = editorWith(false);
    expect(find(locked, "cleanText")).toBeUndefined();
    expect(find(locked, "stash")).toBeUndefined();
    locked.destroy();
  });
});
