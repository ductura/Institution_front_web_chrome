// @vitest-environment jsdom
// ED-OGL-15: in the reading view the sheet is read-only (EditorPageWork vetoes editing), so no Svi alati command changes
// the text, and the focus command changes its name with the state (the tool row's button does the same).
import { Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensionsV2 } from "@/editor";

import { FOCUS_EXIT_TITLE, sampleTitle } from "./command-glyphs";
import { paletteActions } from "./palette";

const DOC = { type: "doc", content: [
  { type: "heading", attrs: { level: 2, nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc0" }, content: [{ type: "text", text: "Uvod" }] },
  { type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc1" }, content: [{ type: "text", text: "Ogledan tekst." }] },
] };

/** What EditorPageWork does while the reading view is on. */
function reading() {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: DOC });
  editor.registerPlugin(new Plugin({ key: new PluginKey("studentReading"), props: { editable: () => false } }));
  return editor;
}

beforeEach(() => {
  vi.useFakeTimers();
  Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(async () => undefined) }, configurable: true });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("Svi alati in the reading view (ED-OGL-15)", () => {
  it("the sheet is not editable, and no command that is offered changes the text", async () => {
    const editor = reading();
    editor.commands.setTextSelection({ from: 3, to: 9 });
    expect(editor.isEditable).toBe(false);
    const before = JSON.stringify(editor.getJSON());
    const actions = paletteActions(editor, () => {}, () => {});
    expect(actions.length).toBeGreaterThan(3);
    for (const action of actions) {
      if (action.disabled) continue;
      try { action.run?.(); } catch { /* a door the test page does not have; it still must not touch the text */ }
      await vi.runAllTimersAsync();
      expect(JSON.stringify(editor.getJSON()), `after ${action.id}`).toBe(before);
    }
    // The writing tools are not offered at all, not even greyed.
    const writing = ["bold", "italic", "caseUp", "toQuote", "stash", "comment", "importText", "noteSelf", "moveParagraphUp"];
    for (const id of writing) expect(actions.find((a) => a.id === id && !a.disabled), id).toBeUndefined();
    editor.destroy();
  });

  it("a writing command run by hand is refused while the sheet is read-only", async () => {
    const editor = reading();
    editor.commands.setTextSelection({ from: 3, to: 9 });
    const before = JSON.stringify(editor.getJSON());
    for (const action of paletteActions(editor, () => {}).filter((a) => ["bold", "caseUp", "toQuote", "moveParagraphDown", "cleanText"].includes(a.id))) {
      action.run?.();
      await vi.runAllTimersAsync();
    }
    expect(JSON.stringify(editor.getJSON())).toBe(before);
    editor.destroy();
  });

  it("the focus command offers the way out while focus mode is on, and the sample's name otherwise", () => {
    const editor = reading();
    const off = paletteActions(editor, () => {}).find((a) => a.id === "focus")!;
    const on = paletteActions(editor, () => {}, undefined, true).find((a) => a.id === "focus")!;
    expect(sampleTitle("focus", off.label)).toBe("Fokus");
    expect(sampleTitle("focus", on.label)).toBe(FOCUS_EXIT_TITLE);
    expect(on.label).toBe("Izađi iz fokusa");
    expect(on.disabled).toBe(false);
    expect(on.hint).toBe("Esc");
    editor.destroy();
  });
});
