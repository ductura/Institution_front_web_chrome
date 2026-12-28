// @vitest-environment jsdom
// ED-KRUG-01: a command that takes, moves or writes over the selection waits for a cursor in the text itself. Invented text.
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createEditorExtensionsV3 } from "@/editor";

import { offerSlashCommands } from "../../../../packages/app/src/host/editor/slash-commands";
import { moveSentenceFromMenu } from "../../../../packages/app/src/host/editor/sentence/sentence-menu";
import { blockInUse, selectionInUse, trackTextFocus } from "../../../../packages/app/src/host/editor/text-focus";
import { DEFAULT_SHORTCUT_SETTINGS } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";
import { EDIT_ACTIONS } from "./edit-actions";
import { paletteActions } from "./palette";
import { ON_BLOCK, ON_SELECTION, OVER_SELECTION, withoutHidden } from "./palette-hidden";
import { SAMPLE_COMMANDS, sampleEntryId } from "./sample-commands";
import { toolLine } from "./tool-line";

let editor: Editor;
let stop: () => void;
beforeEach(() => {
  document.body.innerHTML = `<div id="sheet"></div><input id="note"><button id="tool">Alat</button><div role="dialog"><input id="search"></div>`;
  editor = new Editor({ element: document.querySelector<HTMLElement>("#sheet")!, extensions: createEditorExtensionsV3(), content: {
    type: "doc", content: [
      { type: "paragraph", attrs: { nodeId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3" }, content: [{ type: "text", text: "Rijeka raste. Potok stoji." }] },
    ] } });
  // V3 is the first document whose selected text can really become a footnote.
  const withdraw = offerSlashCommands(editor, { fusnota: () => {} });
  const untrack = trackTextFocus(editor);
  stop = () => { untrack(); withdraw(); };
});
afterEach(() => { stop(); editor.destroy(); document.body.replaceChildren(); });

const focus = (id: string) => document.querySelector<HTMLElement>(id)!.focus();
const mark = (from: number, to: number) => editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, from, to)));
const listed = () => new Map(withoutHidden(editor as never, paletteActions(editor as never, () => {})).map((a) => [a.id, a.disabled ?? false]));

describe("the selection a command may change (ED-KRUG-01)", () => {
  it("is the one of the last place that takes writing, whatever button or window has the focus now", () => {
    expect(selectionInUse(editor)).toBe(true);
    editor.view.dom.focus();
    focus("#tool");
    focus("#search");
    expect(selectionInUse(editor)).toBe(true);
    focus("#note");
    focus("#tool");
    focus("#search");
    expect(selectionInUse(editor)).toBe(false);
    expect(blockInUse(editor)).toBe(false);
    editor.view.dom.focus();
    expect(selectionInUse(editor)).toBe(true);
  });

  it("puts off the commands that take, move or write over it, and leaves the rest", () => {
    mark(1, 7);
    editor.view.dom.focus();
    const taking = ["cut", "stash", "toFootnote", "toQuote", "toTable", "caseUp", "moveParagraphUp", "duplicateBlock", "removeBlock", "convert", "hole", "sourceHole"];
    expect(taking.filter((id) => listed().get(id))).toEqual([]);
    focus("#note");
    expect(taking.filter((id) => !listed().get(id))).toEqual([]);
    expect(listed().get("bold")).toBe(false);
    expect(listed().get("find")).toBe(true);
    // With nothing marked an insertion only adds.
    mark(3, 3);
    expect(listed().get("hole")).toBe(false);
    expect(listed().get("removeBlock")).toBe(true);
  });

  it("says why a tool is grey, and never that the work is only for reading", () => {
    const line = (id: string) => toolLine(withoutHidden(editor as never, paletteActions(editor as never, () => {})).find((a) => a.id === id)!, DEFAULT_SHORTCUT_SETTINGS, false).line;
    mark(3, 3);
    editor.view.dom.focus();
    expect(line("cut")).toBe("Prvo označite tekst.");
    mark(1, 7);
    for (const id of ["cut", "stash", "removeBlock", "hole"]) {
      editor.view.dom.focus();
      expect(line(id), id).not.toBe("Prvo kliknite u tekst rada.");
      focus("#note");
      expect(line(id), id).toBe("Prvo kliknite u tekst rada.");
    }
  });

  it("moves no sentence from a field", () => {
    mark(3, 3);
    focus("#note");
    expect(moveSentenceFromMenu(editor, "up")).toBe("outside");
    editor.view.dom.focus();
    expect(moveSentenceFromMenu(editor, "up")).toBe("first");
  });

  it("names only commands there are", () => {
    const known = new Set<string | null>([...EDIT_ACTIONS.map(({ tool }) => tool), ...SAMPLE_COMMANDS.flatMap((entry) => [sampleEntryId(entry), entry.id, entry.ours ?? entry.id]),
      "cut", "caseUp", "caseLow", "caseFirst"]);
    expect([...ON_SELECTION, ...ON_BLOCK, ...OVER_SELECTION].filter((id) => !known.has(id))).toEqual([]);
  });
});
