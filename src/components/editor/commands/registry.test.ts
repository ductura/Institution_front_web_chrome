// @vitest-environment jsdom
// NAR-8: the command lists of the palette and the right-click menu, pinned as they were before the registry. Invented text.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV3 } from "@/editor";

import { messagesHr as t } from "@/lib/i18n/messages.hr";

import { textMenuEntries, type MenuContext } from "../../../../packages/app/src/host/editor/toolbar/context-menu-model";
import { triggerItems } from "../triggers/items";
import { editorTriggersHr } from "../triggers/messages.hr";
import { paletteActions } from "./palette";
import { BLOCK_COMMANDS, INSERT_COMMANDS } from "./registry";
import { currentShortcutSettings } from "./shortcut-settings";
import { toolLine } from "./tool-line";
import { withToolNames } from "./tool-names";

const base: MenuContext = { role: "student", editable: true, hasSelection: true, canComment: true };
const rows = (c: MenuContext) => (textMenuEntries(c) ?? []).map((e) =>
  e.kind === "item" ? [e.id, e.label, e.hint ?? "", e.disabled ? "off" : ""].join("|") : `${e.kind}|${"label" in e ? e.label : ""}`);

const slashRows = () => triggerItems({ mode: "slash", query: "", from: 0, to: 1 }, [], {}, () => {}).map((item) => `${item.label}|${item.hint}`);

function paletteActionsOn(select: boolean, editable: boolean) {
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(), editable, content: {
    type: "doc", content: [{ type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3" }, content: [{ type: "text", text: "Ogledni tekst o rijekama." }] }] } });
  if (select) editor.commands.setTextSelection({ from: 3, to: 12 });
  const list = paletteActions(editor as never, () => {});
  editor.destroy();
  return list;
}

const paletteRows = (select: boolean, editable = true) =>
  paletteActionsOn(select, editable).map((a) => [a.id, a.label, a.hint ?? "", a.disabled ? "off" : ""].join("|"));

/** What "Svi alati" writes for a tool: its name, and the keys beside it. */
const allToolsRows = () => withToolNames(paletteActionsOn(true, true))
  .map((command) => [command.id, command.label, toolLine(command, currentShortcutSettings(), false).line ?? ""].join("|"));

describe("the command lists (NAR-8)", () => {
  it("the right-click menu offers the same entries, names and keys", () => {
    expect({
      selection: rows(base),
      inQuoteWithoutFootnote: rows({ ...base, inQuote: true, footnote: false }),
      caret: rows({ ...base, hasSelection: false }),
      teacher: rows({ ...base, role: "teacher" }),
      collaborator: rows({ ...base, role: "collaborator" }),
    }).toMatchSnapshot();
  });

  it("the palette offers the same entries, names and keys", () => {
    expect({ selection: paletteRows(true), caret: paletteRows(false), readOnly: paletteRows(false, false) }).toMatchSnapshot();
  });

  it("the slash menu and All tools offer the same entries, names and keys", () => {
    expect({ slash: slashRows(), allTools: allToolsRows() }).toMatchSnapshot();
  });

  it("every block command has one name in the palette, in All tools and behind the slash menu", () => {
    const palette = paletteActionsOn(true, true);
    const allTools = withToolNames(palette);
    const slash = slashRows().map((row) => row.split("|")[0]);
    for (const { tool, name, slash: typed } of BLOCK_COMMANDS) {
      // The numbered item is in the v4 document only; the palette of this v3 work lists it greyed from the sample.
      expect(palette.filter((a) => a.label === name).length, name).toBeGreaterThan(0);
      expect(allTools.filter((a) => a.label === name).length, name).toBeGreaterThan(0);
      expect(allTools.find((a) => a.id === tool)?.label ?? name, tool).toBe(name);
      expect(slash, typed).toContain(`/${typed}`);
      expect(editorTriggersHr.command[typed as keyof typeof editorTriggersHr.command][0], typed).toBe(name);
    }
  });

  it("every insert has one name in the palette, in All tools, behind the slash menu and in the toolbar", () => {
    const palette = paletteActionsOn(true, true);
    const slash = slashRows().map((row) => row.split("|")[0]);
    for (const { tool, name, slash: typed } of INSERT_COMMANDS) {
      // A `sample:` entry stands in where no command of ours answers; a command the work does not offer is absent.
      for (const list of [palette, withToolNames(palette)]) {
        for (const entry of list.filter((a) => a.id === tool || a.id === `sample:${tool}`)) expect(entry.label, tool).toBe(name);
      }
      expect(slash, typed).toContain(`/${typed}`);
      expect(editorTriggersHr.command[typed as keyof typeof editorTriggersHr.command][0], typed).toBe(name);
      if (tool in t.toolbar.insertItems) expect(t.toolbar.insertItems[tool as keyof typeof t.toolbar.insertItems], tool).toBe(name);
    }
  });
});
