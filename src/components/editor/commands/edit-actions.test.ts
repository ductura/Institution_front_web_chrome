// @vitest-environment jsdom
// ED-POB-76: one action, two ways. The list of actions is held against what the editor really offers. Invented text.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { Editor } from "@tiptap/core";
import { describe, expect, it } from "vitest";

import { createEditorExtensionsV4 } from "@/editor";

import { BUBBLE_ACTIONS } from "../../../../packages/app/src/host/editor/selection-bubble/bubble-model";
import { REQUESTABLE_ACTIONS } from "../../../../packages/app/src/host/editor/selection-bubble/selection-action-event";
import { CONTEXT_ACTIONS } from "../../../../packages/app/src/host/editor/toolbar/context-button";
import { textMenuEntries } from "../../../../packages/app/src/host/editor/toolbar/context-menu-model";
import { GROUP, SAME } from "./bar-entries";
import { BAR_MENUS, EDIT_ACTIONS, NOT_EDITING, toolPlace, type SheetWay } from "./edit-actions";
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

const root = resolve(__dirname, "../../../..");
const source = (file: string) => readFileSync(resolve(root, file), "utf8");
const APP = "packages/app/src/host/editor/";
/** Ids the right click offers on a table, a picture or a citation, read from the menu's own code. */
const objectIds = [...new Set([...source(`${APP}selection-bubble/TextMenu.tsx`).matchAll(/\{ kind: "item"(?: as const)?, id: "(\w+)"/g), ...source(`${APP}selection-bubble/block-menu.ts`).matchAll(/(?:item\(|\[)"(\w+)"/g)].map((match) => match[1]!))];
/** The bubble's further actions live in its type only. */
const bubbleMore = [...(/export type BubbleAction =([^;]+);/.exec(source(`${APP}selection-bubble/bubble-model.ts`))?.[1] ?? "").matchAll(/"([\w.]+)"/g)].map((match) => match[1]!);
/** The tool row's entries the palette has no command of its own for. */
const barOnly = Object.entries(GROUP).filter(([id, group]) => !(id in SAME) && !NOT_EDITING[group]).map(([id]) => id);

const ways: Record<string, readonly string[]> = {
  menu: menuIds,
  object: objectIds,
  bubble: [...BUBBLE_ACTIONS, ...bubbleMore, "marker"],
  context: CONTEXT_ACTIONS,
  key: SHORTCUTS.map(({ id }) => id),
  slash: ["tablica", "slika", "fusnota", "ref", "fraza"],
  at: ["add"],
  click: ["table"],
};
const onSheet = new Set(EDIT_ACTIONS.flatMap(({ sheet }) => sheet));
const inTool = EDIT_ACTIONS.flatMap(({ tool }) => (tool === null ? [] : [tool]));

const sample = () => new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV4(), content: {
  type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ogledni tekst o vrtu." }] }] } });

describe("ED-POB-76: one action, two ways", () => {
  it("knows every action of the right click, the bubble and the button at the cursor", () => {
    expect(objectIds).toContain("removeObject");
    expect(bubbleMore).toContain("openLink");
    const missing = (["menu", "object", "bubble", "context"] as const).flatMap((kind) => ways[kind]!.map((id): SheetWay => `${kind}:${id}`)).filter((way) => !onSheet.has(way));
    expect(missing).toEqual([]);
  });

  it("knows every key that writes and every tool of the row that changes the work", () => {
    expect(SHORTCUTS.filter((s) => "writes" in s && s.writes && !onSheet.has(`key:${s.id}`)).map(({ id }) => id)).toEqual([]);
    expect(barOnly.filter((id) => !BAR_MENUS[id] && !inTool.includes(`bar:${id}`))).toEqual([]);
  });

  it("knows every command of the palette that changes the work, once", () => {
    const missing = [...palette].filter(([id, group]) => !NOT_EDITING[group] && !inTool.includes(id)).map(([id]) => id);
    expect(missing).toEqual([]);
    expect(inTool.filter((id, at) => inTool.indexOf(id) !== at)).toEqual([]);
    for (const id of REQUESTABLE_ACTIONS) expect(inTool, id).toContain(id);
  });

  it("names only ways that exist", () => {
    expect([...onSheet].filter((way) => { const at = way.indexOf(":"); return !ways[way.slice(0, at)]?.includes(way.slice(at + 1)); })).toEqual([]);
    expect(inTool.filter((id) => (id.startsWith("bar:") ? !barOnly.includes(id.slice(4)) : !palette.has(id)))).toEqual([]);
  });

  it("an action with one way says why, and one with both needs no reason", () => {
    const said = (text?: string) => text !== undefined && text.trim() !== "";
    const wrong = EDIT_ACTIONS.filter(({ sheet, tool, only, gap }) => (sheet.length > 0 && tool !== null ? said(only) : said(only) === said(gap)));
    expect(wrong).toEqual([]);
  });

  it("two ways are proved to call one command", () => {
    const unproved = EDIT_ACTIONS.filter(({ sheet, tool, same, pressed, gap }) => sheet.length > 0 && tool !== null && !gap && !pressed && !same?.length);
    expect(unproved).toEqual([]);
    const gone = EDIT_ACTIONS.flatMap(({ same }) => same ?? []).filter(([file, code]) => !source(file).includes(code));
    expect(gone).toEqual([]);
  });

  it("a key and its command leave the same text", () => {
    const keys: Record<string, KeyboardEventInit> = {
      undo: { key: "z", keyCode: 90 }, redo: { key: "y", keyCode: 89 }, bold: { key: "b", keyCode: 66 }, italic: { key: "i", keyCode: 73 },
      paragraph: { key: "0", keyCode: 48, altKey: true }, heading1: { key: "1", keyCode: 49, altKey: true }, heading2: { key: "2", keyCode: 50, altKey: true }, heading3: { key: "3", keyCode: 51, altKey: true },
      bulletList: { key: "*", keyCode: 56, shiftKey: true }, numberedList: { key: "&", keyCode: 55, shiftKey: true }, quote: { key: "(", keyCode: 57, shiftKey: true },
    };
    const after = (tool: string, key: string, act: (editor: Editor) => void) => {
      const editor = sample();
      // A heading to turn back into a paragraph; a change to take back and to repeat.
      if (tool === "paragraph") editor.chain().setTextSelection(3).setNode("heading", { level: 2 }).run();
      editor.commands.setTextSelection({ from: 1, to: 8 });
      if (tool === "undo" || tool === "redo") editor.commands.insertContent("Vrt");
      if (tool === "redo") editor.commands.undo();
      // Each editor names its blocks anew, so the names are left out of the comparison.
      const text = () => JSON.stringify(editor.getJSON(), (name, value: unknown) => (name === "nodeId" ? undefined : value));
      const before = text();
      act(editor);
      const done = text();
      editor.destroy();
      expect(done, `${tool} (${key}) changed nothing`).not.toBe(before);
      return done;
    };
    for (const { tool, sheet } of EDIT_ACTIONS.filter((action) => action.pressed)) {
      const key = sheet[0]!.slice("key:".length);
      const byKey = after(tool!, key, (editor) => { editor.view.someProp("handleKeyDown", (handle) => handle(editor.view, new KeyboardEvent("keydown", { ctrlKey: true, ...keys[key] }))); });
      const byTool = after(tool!, key, (editor) => { (paletteActions(editor as never, () => {}).find((action) => action.id === tool) as { run?: () => void }).run!(); });
      expect(byTool, tool!).toBe(byKey);
    }
  });

  it("names a tool's place so that the palette can show it", () => {
    expect(toolPlace({ id: "image", label: "Slika", group: COMMAND_GROUP["image"]! })).toBe("Umetni, Slika");
  });

  it("the palette the student opens has no command outside the lists", () => {
    const editor = sample();
    const strange = paletteActions(editor as never, () => {}).filter((a) => !("searchOnly" in a && a.searchOnly) && !palette.has(a.id) && !a.id.startsWith("sample:")).map(({ id }) => id);
    editor.destroy();
    expect(strange).toEqual([]);
  });
});
