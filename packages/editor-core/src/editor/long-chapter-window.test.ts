// @vitest-environment node
import { Editor } from "@tiptap/core";
import { TextSelection } from "@tiptap/pm/state";
import { describe, expect, it } from "vitest";

import { ArrowCollapse } from "./arrow-collapse";
import { createEditorExtensions } from "./schema";
import {
  LONG_CHAPTER_ATTRIBUTE, LONG_CHAPTER_MIN_BLOCKS, LONG_CHAPTER_NEAR, LONG_CHAPTER_NEAR_CLASS, LongChapterWindow, isRealized, longChapterKey, selectedBlock,
} from "./long-chapter-window";

/** ED-DJELOMICNO-CRTANJE: only the caret's block and its neighbours are decorated (near); the rest is far by CSS. Invented text. */

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

function editorOf(blocks: number): Editor {
  const editor = new Editor({
    element: null,
    extensions: [...createEditorExtensions(), LongChapterWindow],
    content: {
      type: "doc",
      content: Array.from({ length: blocks }, (_, i) => ({
        type: "paragraph", attrs: { nodeId: ID(i + 1) }, content: [{ type: "text", text: `Ogledni odlomak ${i}.` }],
      })),
    },
  });
  editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
  return editor;
}

/** The indexes of the top-level blocks decorated as near the caret. */
function near(editor: Editor): number[] {
  const set = longChapterKey.getState(editor.state)!.set;
  const found: number[] = [];
  let pos = 0;
  editor.state.doc.forEach((node, _o, index) => {
    if (set.find(pos, pos + node.nodeSize).some((d) => d.from === pos && (d as unknown as { type: { attrs: { class?: string } } }).type.attrs.class === LONG_CHAPTER_NEAR_CLASS)) found.push(index);
    pos += node.nodeSize;
  });
  return found;
}

function rootAttributes(editor: Editor): Record<string, string> {
  const props = longChapterKey.get(editor.state)!.props.attributes as (state: typeof editor.state) => Record<string, string>;
  return props(editor.state);
}

/** What the IntersectionObserver reports: the blocks `lo..hi` are on the screen. Until then every block is realized. */
function viewportIs(editor: Editor, viewport: { lo: number; hi: number } | null): void {
  editor.view.dispatch(editor.state.tr.setMeta(longChapterKey, { viewport }));
}

function caretIn(editor: Editor, index: number): void {
  let pos = 0;
  editor.state.doc.forEach((node, _o, i) => { if (i < index) pos += node.nodeSize; });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos + 1)));
}

describe("LongChapterWindow", () => {
  it.each([LONG_CHAPTER_MIN_BLOCKS + 50, 120])("moves the model caret immediately for Ctrl+Home and Ctrl+End without capturing composition or other shortcuts, in a work of %i blocks", (blocks) => {
    const editor = editorOf(blocks);
    viewportIs(editor, { lo: 90, hi: 110 });
    caretIn(editor, 100);
    const plugin = longChapterKey.get(editor.state)!;
    const press = (key: string, extra: Partial<KeyboardEvent> = {}) => {
      const view = { state: editor.state, editable: true, dispatch: editor.view.dispatch.bind(editor.view) };
      return plugin.props.handleKeyDown!.call(plugin, view as typeof editor.view, { key, ctrlKey: true, ...extra } as KeyboardEvent);
    };
    expect(press("End", { shiftKey: true, altKey: true })).toBe(false);
    expect(press("Home", { metaKey: true })).toBe(false);
    expect(press("End", { isComposing: true })).toBe(false);
    expect(press("Home", { ctrlKey: false })).toBe(false);
    expect(selectedBlock(editor.state)).toBe(100);
    expect(press("Home")).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText("Prvi"));
    expect(press("End")).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText("Zadnji"));
    expect(editor.state.doc.firstChild!.textContent).toBe("PrviOgledni odlomak 0.");
    expect(editor.state.doc.lastChild!.textContent).toBe(`Ogledni odlomak ${blocks - 1}.Zadnji`);
  });

  it("reads the browser's caret before a key is handled, except a key of an input method", () => {
    const editor = editorOf(3);
    let read = 0;
    const press = (init: Partial<KeyboardEvent>, composing = false) => {
      const keydown = longChapterKey.get(editor.state)!.props.handleDOMEvents!.keydown!;
      const view = { composing, domObserver: { flush: () => { read += 1; } } } as unknown as typeof editor.view;
      expect(keydown.call(longChapterKey.get(editor.state)!, view, { key: "Enter", keyCode: 13, isComposing: false, ...init } as KeyboardEvent)).toBe(false);
      return read;
    };
    expect(press({})).toBe(1);
    expect(press({ key: "a", keyCode: 65 })).toBe(2);
    expect(press({ key: "Process", keyCode: 229 })).toBe(2);
    expect(press({ isComposing: true })).toBe(2);
    expect(press({}, true)).toBe(2);
  });

  it("puts its own caret back as soon as the focus returns, except under a press, an input method or in a text only read", () => {
    const editor = editorOf(3);
    let put = 0;
    const back = (state: object = {}) => {
      const focus = longChapterKey.get(editor.state)!.props.handleDOMEvents!.focus!;
      const view = { editable: true, composing: false, input: { mouseDown: null }, focus: () => { put += 1; }, ...state } as unknown as typeof editor.view;
      expect(focus.call(longChapterKey.get(editor.state)!, view, {} as FocusEvent)).toBe(false);
      return put;
    };
    expect(back()).toBe(1);
    expect(back({ input: { mouseDown: {} } })).toBe(1);
    expect(back({ composing: true })).toBe(1);
    expect(back({ editable: false })).toBe(1);
  });

  it("reads the caret before a selected block is let go, in the order the sheet loads its extensions", () => {
    const editor = new Editor({ element: null, extensions: [...createEditorExtensions(), ArrowCollapse, LongChapterWindow], content: { type: "doc", content: [{ type: "paragraph" }] } });
    const { plugins } = editor.extensionManager;
    const reads = plugins.findIndex((plugin) => plugin.spec.key === longChapterKey);
    const guard = plugins.findIndex((plugin) => plugin.props.handleDOMEvents?.keydown && plugin.props.createSelectionBetween);
    expect(reads).toBeGreaterThanOrEqual(0);
    expect(guard).toBeGreaterThan(reads);
  });

  for (const modifier of ["ctrlKey", "metaKey"] as const) {
    it(`keeps both ends of a Shift selection drawn with ${modifier}, then inserts immediately`, () => {
      const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
      viewportIs(editor, { lo: 90, hi: 110 });
      caretIn(editor, 100);
      const anchor = editor.state.selection.anchor;
      const plugin = longChapterKey.get(editor.state)!;
      const press = (key: string, shiftKey: boolean) => {
        const view = { state: editor.state, editable: true, dispatch: editor.view.dispatch.bind(editor.view) };
        const event = { key, ctrlKey: modifier === "ctrlKey", metaKey: modifier === "metaKey", shiftKey } as KeyboardEvent;
        expect(plugin.props.handleKeyDown!.call(plugin, view as typeof editor.view, event)).toBe(true);
      };
      press("End", true);
      viewportIs(editor, { lo: 240, hi: 249 });
      expect(editor.state.selection.anchor).toBe(anchor);
      expect(editor.state.selection.head).toBe(editor.state.doc.content.size - 1);
      expect(near(editor)).toContain(100);
      expect(near(editor)).not.toContain(170);
      press("Home", true);
      viewportIs(editor, { lo: 0, hi: 10 });
      expect(editor.state.selection.anchor).toBe(anchor);
      expect(editor.state.selection.head).toBe(1);
      expect(near(editor)).toContain(100);
      press("Home", false);
      expect(editor.state.selection.empty).toBe(true);
      expect(near(editor)).not.toContain(100);
      editor.view.dispatch(editor.state.tr.insertText("Č"));
      press("End", false);
      editor.view.dispatch(editor.state.tr.insertText("ž🌿"));
      expect(editor.state.doc.firstChild!.textContent).toBe("ČOgledni odlomak 0.");
      expect(editor.state.doc.lastChild!.textContent).toBe("Ogledni odlomak 249.ž🌿");
    });
  }

  it("decorates nothing and sets no root attribute in a short document", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS - 1);
    expect(near(editor)).toEqual([]);
    expect(rootAttributes(editor)).toEqual({});
  });

  it("sets the root attribute and decorates only the caret's block and its neighbours in a long document", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    caretIn(editor, 100);
    expect(selectedBlock(editor.state)).toBe(100);
    expect(rootAttributes(editor)).toEqual({ [LONG_CHAPTER_ATTRIBUTE]: "" });
    const decorated = near(editor);
    const last = editor.state.doc.childCount - 1;
    // The first and the last block are always realized, the viewport here is only block 0.
    expect(decorated).toEqual([0, ...Array.from({ length: 2 * LONG_CHAPTER_NEAR + 1 }, (_, i) => 100 - LONG_CHAPTER_NEAR + i), last]);
  });

  it("clips the window at both ends of the document", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    const last = editor.state.doc.childCount - 1;
    caretIn(editor, 0);
    expect(near(editor)).toEqual([...Array.from({ length: LONG_CHAPTER_NEAR + 1 }, (_, i) => i), last]);
    caretIn(editor, last);
    expect(near(editor)).toEqual([0, ...Array.from({ length: LONG_CHAPTER_NEAR + 1 }, (_, i) => last - LONG_CHAPTER_NEAR + i)]);
  });

  it("moves the window with the caret in the same transaction, also to a block far below", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    caretIn(editor, 20);
    caretIn(editor, 240);
    expect(near(editor)).toContain(240);
    expect(near(editor)).not.toContain(20);
  });

  it("keeps the window through typing and redraws it after Enter", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    caretIn(editor, 100);
    const before = near(editor);
    editor.view.dispatch(editor.state.tr.insertText("abc"));
    expect(near(editor)).toEqual(before);
    editor.commands.splitBlock();
    expect(selectedBlock(editor.state)).toBe(101);
    expect(near(editor)).toContain(101);
    expect(near(editor)).toContain(101 + LONG_CHAPTER_NEAR);
    expect(near(editor)).not.toContain(101 + LONG_CHAPTER_NEAR + 1);
    expect(near(editor)).not.toContain(96);
  });

  it("realizes everything until the observer reports, then the blocks of the viewport, clipped to the document", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    const count = editor.state.doc.childCount;
    expect(near(editor)).toHaveLength(count);
    viewportIs(editor, { lo: 150, hi: 160 });
    expect(near(editor)).toEqual([0, 1, 2, 3, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, count - 1]); // the caret is in block 0
    viewportIs(editor, { lo: count - 2, hi: count + 40 });
    expect(near(editor)).toContain(count - 2);
    viewportIs(editor, null);
    expect(near(editor)).toHaveLength(count);
  });

  it("isRealized: a short document is always realized, a long one by caret, ends and viewport", () => {
    expect(isRealized(LONG_CHAPTER_MIN_BLOCKS - 1, 5, 100, { lo: 0, hi: 0 })).toBe(true);
    expect(isRealized(300, 50, 100, { lo: 0, hi: 0 })).toBe(false);
    expect(isRealized(300, 50, 100, null)).toBe(true);
    expect(isRealized(300, 103, 100, { lo: 0, hi: 0 })).toBe(true);
    expect(isRealized(300, 104, 100, { lo: 0, hi: 0 })).toBe(false);
    expect(isRealized(300, 299, 100, { lo: 0, hi: 0 })).toBe(true);
    expect(isRealized(300, 200, 100, { lo: 190, hi: 210 })).toBe(true);
  });

  it("changes neither the document nor the text", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 5);
    const json = JSON.stringify(editor.getJSON());
    caretIn(editor, 50);
    expect(JSON.stringify(editor.getJSON())).toBe(json);
  });
});
