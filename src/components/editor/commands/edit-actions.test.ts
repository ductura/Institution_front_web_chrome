// @vitest-environment jsdom
// ED-POB-76: one action, two ways. The list of actions is held against what the editor really offers. Invented text.
import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";

import { BUBBLE_ACTIONS } from "../../../../packages/app/src/host/editor/selection-bubble/bubble-model";
import { REQUESTABLE_ACTIONS } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { CONTEXT_ACTIONS } from "../../../../packages/app/src/host/editor/toolbar/context-button";
import { textMenuEntries } from "../../../../packages/app/src/host/editor/toolbar/context-menu-model";
import { EDIT_ACTIONS, NOT_EDITING, NOT_SHOWN, type SheetWay } from "./edit-actions";
import { paletteActions } from "./palette";
import { COMMAND_GROUP, type PaletteGroup } from "./palette-groups";
import { SAMPLE_COMMANDS, sampleEntryId } from "./sample-commands";
import { SHORTCUTS } from "./shortcut-definitions";

const menuIds = [true, false].flatMap((hasSelection) =>
  (textMenuEntries({ role: "student", editable: true, hasSelection, canComment: true }) ?? []).flatMap((entry) => (entry.kind === "item" ? [entry.id] : [])));

/** Every command of the palette and its group, from its own lists. */
const palette = new Map<string, PaletteGroup>([
  ...SAMPLE_COMMANDS.filter(({ ours }) => ours === null).map((entry) => [sampleEntryId(entry), entry.group] as const),
  ...Object.entries(COMMAND_GROUP),
]);

const ways: Record<string, readonly string[]> = {
  menu: menuIds,
  bubble: [...BUBBLE_ACTIONS, "marker"],
  context: CONTEXT_ACTIONS,
  key: SHORTCUTS.map(({ id }) => id),
  slash: ["tablica", "slika", "fusnota", "ref", "fraza"],
  click: ["table"],
};
const onSheet = new Set(EDIT_ACTIONS.flatMap(({ sheet }) => sheet));
const inTool = EDIT_ACTIONS.flatMap(({ tool }) => (tool === null ? [] : [tool]));

describe("ED-POB-76: one action, two ways", () => {
  it("knows every action of the right click, the bubble and the button at the cursor", () => {
    const missing = (["menu", "bubble", "context"] as const).flatMap((kind) => ways[kind]!.map((id): SheetWay => `${kind}:${id}`)).filter((way) => !onSheet.has(way) && !(way.startsWith("context:") && way.slice(8) in NOT_SHOWN));
    expect(missing).toEqual([]);
  });

  it("knows every command of the palette that changes the work, once", () => {
    const missing = [...palette].filter(([id, group]) => !NOT_EDITING[group] && !inTool.includes(id)).map(([id]) => id);
    expect(missing).toEqual([]);
    expect(inTool.filter((id, at) => inTool.indexOf(id) !== at)).toEqual([]);
    for (const id of REQUESTABLE_ACTIONS) expect(inTool, id).toContain(id);
  });

  it("names only ways that exist", () => {
    expect([...onSheet].filter((way) => { const at = way.indexOf(":"); return !ways[way.slice(0, at)]?.includes(way.slice(at + 1)); })).toEqual([]);
    expect(inTool.filter((id) => !palette.has(id))).toEqual([]);
    // A place the button does not show is no way yet.
    for (const id of Object.keys(NOT_SHOWN)) { expect(ways.context, id).toContain(id); expect(onSheet.has(`context:${id}`), id).toBe(false); }
  });

  it("an action with one way says why, and one with both needs no reason", () => {
    const wrong = EDIT_ACTIONS.filter(({ sheet, tool, only }) => (sheet.length > 0 && tool !== null) === (only !== undefined && only.trim() !== ""));
    expect(wrong).toEqual([]);
  });

  it("the palette the student opens has no command outside the lists", () => {
    const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), content: {
      type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ogledni tekst o vrtu." }] }] } });
    const strange = paletteActions(editor as never, () => {}).filter((a) => !("searchOnly" in a && a.searchOnly) && !palette.has(a.id) && !a.id.startsWith("sample:")).map(({ id }) => id);
    editor.destroy();
    expect(strange).toEqual([]);
  });
});
