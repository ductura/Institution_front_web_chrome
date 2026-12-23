// @vitest-environment jsdom
// An arrow on a selected block goes on to what stands beside it, and the block it reaches stays selected.
import { Editor } from "@tiptap/core";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";
import { afterEach, describe, expect, it } from "vitest";

import { keepArrowedBlock } from "./arrow-block";
import { ArrowCollapse, collapsedByArrow } from "./arrow-collapse";
import { V4_CORE_EXTENSIONS } from "./extensions-v4";
import { createEditorExtensionsV4 } from "./schema";

let editor: Editor;
afterEach(() => editor.destroy());

const TABLE = { type: "table", attrs: { rows: [["A"]], header: false, stripes: false, landscape: false } };
const line = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
/** Positions: "ab" 0 to 4, the table 4, the page break 5, "cd" from 6. */
function open(extensions = [ArrowCollapse]) {
  editor = new Editor({
    element: document.body.appendChild(document.createElement("div")), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: [...createEditorExtensionsV4(), ...extensions],
    content: { type: "doc", content: [line("ab"), TABLE, { type: "pageBreak" }, line("cd")] },
  });
}
const CODES: Record<string, number> = { Home: 36, ArrowLeft: 37, ArrowRight: 39, ArrowDown: 40 }; // ProseMirror reads the code
const press = (key: string) => editor.view.dom.dispatchEvent(new KeyboardEvent("keydown", { key, keyCode: CODES[key], bubbles: true, cancelable: true }));

describe("an arrow on a selected block", () => {
  it("goes on to the block beside it with the left and right arrow", () => {
    open();
    editor.commands.setNodeSelection(4);
    expect(collapsedByArrow(editor.state, { key: "ArrowRight", shiftKey: false, ctrlKey: false, altKey: false, metaKey: false })).toBeNull();
    press("ArrowRight");
    expect(editor.state.selection).toMatchObject({ from: 5, to: 6 });
    press("ArrowLeft");
    expect(editor.state.selection).toMatchObject({ from: 4, to: 5 });
  });

  it("keeps the reached block against a caret the browser moves itself, however late to the start of the text, and gives way to a press or a key", () => {
    let now = 1_000;
    const guard = keepArrowedBlock(() => now);
    open([]);
    editor.registerPlugin(guard);
    const { doc } = editor.state;
    const read = (at = 1) => editor.view.someProp("createSelectionBetween", (f) => f(editor.view, doc.resolve(at), doc.resolve(at)));
    const arrive = () => { editor.commands.setNodeSelection(4); press("ArrowDown"); expect(editor.state.selection.from).toBe(5); };
    editor.commands.setNodeSelection(5);
    expect(read(2)).toBeFalsy(); // selected by a click or a command: only the start of the text is not believed
    expect(read()).toBeInstanceOf(NodeSelection);
    press("x"); // the letter itself makes Chromium move its caret there
    expect(read()).toBeInstanceOf(NodeSelection);
    arrive();
    expect(read()).toBeInstanceOf(NodeSelection);
    expect(read(2)).toBeInstanceOf(NodeSelection);
    now += 5_000;
    expect(read()).toBeInstanceOf(NodeSelection);
    expect(read(2)).toBeFalsy();
    arrive();
    editor.view.dom.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    expect(read()).toBeFalsy();
    arrive();
    press("Home");
    expect(read()).toBeFalsy();
    arrive();
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 2)));
    expect(read()).toBeFalsy();
  });
});
