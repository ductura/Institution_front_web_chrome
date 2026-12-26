// @vitest-environment jsdom
// NAR-2: under every tool of "Svi alati" its shortcut from the one list, or for a grey one what has to be done first.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV2, createEditorExtensionsV4 } from "@/editor";
import { DEFAULT_SHORTCUT_SETTINGS } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";
import { toolSections } from "./all-tools-logic";
import { editorCommandsHr as text } from "./messages.hr";
import { paletteActions } from "./palette";
import { toolLine } from "./tool-line";

const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), content: {
  type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "cccccccc-cccc-4ccc-8ccc-ccccccccccc2" }, content: [{ type: "text", text: "Ogledni redak." }] }] } });
const lineOf = (id: string, mac = false, settings = DEFAULT_SHORTCUT_SETTINGS) => {
  const command = paletteActions(editor, () => {}).find((action) => action.id === id)!;
  return toolLine(command, settings, mac).line;
};

describe("the line under a tool", () => {
  it.each([["bold", "Ctrl+B"], ["bulletItem", "Ctrl+Shift+8"], ["numberedList", "Ctrl+Shift+7"], ["quote", "Ctrl+Shift+9"], ["heading2", "Ctrl+Alt+2"],
    ["sample:sentenceUp", "Alt+↑"], ["sample:sentenceDown", "Alt+↓"], ["shortcuts", "Ctrl+/"]])("of %s is %s", (id, keys) => {
    expect(lineOf(id)).toBe(keys);
  });

  it("names a Mac's own keys, and none that the person switched off", () => {
    expect(lineOf("bold", true)).toBe("Cmd+B");
    expect(lineOf("focus", false, { ...DEFAULT_SHORTCUT_SETTINGS, enabled: false })).toBeUndefined();
    expect(lineOf("bold", false, { ...DEFAULT_SHORTCUT_SETTINGS, enabled: false })).toBe("Ctrl+B");
  });

  it("says what to do first", () => {
    expect(lineOf("toQuote")).toBe("Prvo označite tekst.");
    expect(lineOf("comment")).toBe("Prvo označite tekst.");
    expect(lineOf("sample:unlink")).toBe("Prvo kliknite u poveznicu.");
    expect(lineOf("sample:strike")).toBe(text.allTools.older);
    editor.commands.selectAll();
    expect(lineOf("toQuote")).toBeUndefined();
    expect(lineOf("comment")).toBe("Ctrl+Alt+M");
    editor.commands.setTextSelection(2);
  });

  it("gives every grey tool a reason, never what the tool would do", () => {
    const about = [text.insertHint, text.phraseHint, text.changeHint, text.sheetTocHint, text.docxHint, "„ ” … ° ×"];
    const grey = paletteActions(editor, () => {}).filter((action) => action.disabled && !action.searchOnly);
    expect(grey.length).toBeGreaterThan(10);
    for (const command of grey) {
      const { line } = toolLine(command, DEFAULT_SHORTCUT_SETTINGS, false);
      expect(line, command.id).toBeTruthy();
      expect(about, command.id).not.toContain(line);
    }
  });

  it("says Esc for the way out of focus, and that an older document has no tables", () => {
    expect(toolLine({ id: "focus", label: "Izađi", group: "Pogled", hint: "Esc" }, { ...DEFAULT_SHORTCUT_SETTINGS, enabled: false }, false).line).toBe("Esc");
    const older = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2() });
    expect(paletteActions(older, () => {}).find(({ id }) => id === "table")?.hint).toBe(text.sample.newSchema);
    older.destroy();
  });

  it("is found by its shortcut, and never by the reason it is grey", () => {
    const find = (query: string) => toolSections([
      { id: "a", label: "Poveznica", group: "Umetanje", keys: "Ctrl+Shift+K" }, { id: "b", label: "Slika", group: "Umetanje", disabled: true, hint: text.sample.notHere },
    ], { query, recentTitle: "", bestTitle: "" }).flatMap(({ items }) => items.map(({ id }) => id));
    expect(find("ctrl+shift+k")).toEqual(["a"]);
    expect(find("stranici")).toEqual([]);
  });

  it("keeps a chapter and a source as they are, and a menu's mark out of the text", () => {
    expect(toolLine({ id: "source:1", label: "Izvor", group: "Izvori", hint: text.selectedText, disabled: true, searchOnly: true }, DEFAULT_SHORTCUT_SETTINGS, false).line).toBeUndefined();
    expect(toolLine({ id: "bar:row:insert", label: "Umetni", group: "Umetanje", hint: "›" }, DEFAULT_SHORTCUT_SETTINGS, false)).toEqual({});
  });
});
