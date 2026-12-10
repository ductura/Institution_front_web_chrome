// @vitest-environment node
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, it, vi } from "vitest";

import { createEditorExtensions, NODE_ID_ATTRIBUTE } from "../editor/schema";

const spy = vi.hoisted(() => ({ calls: 0, probes: 0 }));
vi.mock("../editor/chapter-numbers", async (original) => {
  const real = await original<typeof import("../editor/chapter-numbers")>();
  return { ...real, numberedHeadings: (...args: Parameters<typeof real.numberedHeadings>) => { spy.calls += 1; return real.numberedHeadings(...args); } };
});

// Every probe of the outline (and every full read) asks for the heading holding the cursor once.
vi.mock("../editor/outline", async (original) => {
  const real = await original<typeof import("../editor/outline")>();
  return { ...real, currentHeading: (...args: Parameters<typeof real.currentHeading>) => { spy.probes += 1; return real.currentHeading(...args); } };
});

const { ChapterNumbers, createTocStore, headingPosition } = await import("./index");

/** PERF-4: the live table of contents is not derived again for an edit that leaves every heading and the current chapter alone. */

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
type Spec = ["p" | 1 | 2, string];
const WORK: Spec[] = [[1, "Uvod"], ["p", "Prvi izmišljeni odlomak."], [2, "Cilj rada"], ["p", "Drugi odlomak."], [1, "Okvir"]];

function editorOf(blocks: readonly Spec[]): Editor {
  const editor = new Editor({
    element: null,
    extensions: [...createEditorExtensions(), ChapterNumbers],
    content: {
      type: "doc",
      content: blocks.map(([kind, text], i) => ({
        type: kind === "p" ? "paragraph" : "heading",
        attrs: kind === "p" ? { [NODE_ID_ATTRIBUTE]: ID(i + 1) } : { [NODE_ID_ATTRIBUTE]: ID(i + 1), level: kind },
        content: [{ type: "text", text }],
      })),
    },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}
const type = (editor: Editor, text: string) => editor.view.dispatch(editor.state.tr.insertText(text));
const cursorTo = (editor: Editor, key: string) => editor.commands.setTextSelection(headingPosition(editor.state, key)! + 1);

describe("createTocStore: no re-read without a heading change", () => {
  it("skips the numbering for plain text edits and reads it again for heading edits, additions, removals and level changes", () => {
    const editor = editorOf(WORK);
    const store = createTocStore(editor);
    const stop = store.subscribe(() => {});
    const titles = () => store.getSnapshot().entries.map((e) => `${e.number} ${e.title}`);

    // The cursor sits in the paragraph after the first heading.
    editor.commands.setTextSelection(headingPosition(editor.state, ID(1))! + 8);
    spy.calls = 0;
    type(editor, " još");
    type(editor, " više");
    expect(spy.calls).toBe(0);

    cursorTo(editor, ID(3));
    spy.calls = 0;
    type(editor, "Novi ");
    expect(spy.calls).toBeGreaterThan(0);
    expect(titles()).toEqual(["1 Uvod", "1.1 Novi Cilj rada", "2 Okvir"]);

    // A level change.
    editor.commands.setNode("heading", { level: 1 });
    expect(titles()).toEqual(["1 Uvod", "2 Novi Cilj rada", "3 Okvir"]);

    // A paragraph turned into a heading.
    editor.commands.setTextSelection(headingPosition(editor.state, ID(5))! - 2);
    editor.commands.setNode("heading", { level: 2 });
    expect(titles().length).toBe(4);

    // A heading removed.
    cursorTo(editor, ID(5));
    editor.commands.deleteNode("heading");
    expect(titles().length).toBe(3);

    stop();
    editor.destroy();
  });

  it("does not walk the blocks for typing in a paragraph, and still follows the cursor into another chapter (ZEL-WEB-EDITOR-LATENCIJA)", () => {
    const editor = editorOf(WORK);
    const store = createTocStore(editor);
    const stop = store.subscribe(() => {});

    editor.commands.setTextSelection(headingPosition(editor.state, ID(1))! + 8);
    spy.probes = 0;
    type(editor, " još");
    type(editor, " više");
    expect(spy.probes).toBe(0);
    expect(store.getSnapshot().currentKey).toBe(ID(1));

    // Typing and moving the cursor in one transaction: the cursor lands in the next chapter.
    const into = headingPosition(editor.state, ID(4))! + 2;
    const tr = editor.state.tr.insertText("x");
    editor.view.dispatch(tr.setSelection(TextSelection.create(tr.doc, into + 1)));
    expect(spy.probes).toBeGreaterThan(0);
    expect(store.getSnapshot().currentKey).toBe(ID(3));

    // Typing on in the paragraph of that chapter is skipped again.
    spy.probes = 0;
    type(editor, "y");
    expect(spy.probes).toBe(0);

    stop();
    editor.destroy();
  });
});
