// @vitest-environment jsdom
import { Editor } from "@tiptap/core";
import { Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEditorExtensions, createEditorExtensionsV4 } from "./schema";
import { LONG_CHAPTER_KEEPS, LONG_CHAPTER_KEPT_ATTRIBUTE, LONG_CHAPTER_MIN_BLOCKS, LONG_CHAPTER_PLACEHOLDER_CLASS, LONG_CHAPTER_READING_ATTRIBUTE, LongChapterWindow, longChapterKey } from "./long-chapter-window";

/** ED-DJELOMICNO-CRTANJE: a far paragraph is a placeholder (no text), a realized one is real; the document never changes. Invented text. */

const ID = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const LABEL = "Odlomak izvan prikaza";

class FakeObserver {
  static all: FakeObserver[] = [];
  constructor(readonly callback: IntersectionObserverCallback) { FakeObserver.all.push(this); }
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return []; }
}

let editors: Editor[] = [];
beforeEach(() => {
  FakeObserver.all = [];
  vi.stubGlobal("IntersectionObserver", FakeObserver);
});
afterEach(() => { editors.forEach((e) => e.destroy()); editors = []; vi.unstubAllGlobals(); });

function editorOf(blocks: number, attached = true): Editor {
  const element = document.createElement("div");
  if (attached) document.body.append(element);
  const editor = new Editor({
    element,
    extensions: [...createEditorExtensions(), LongChapterWindow.configure({ placeholderLabel: LABEL })],
    content: {
      type: "doc",
      content: Array.from({ length: blocks }, (_, i) => ({
        type: "paragraph", attrs: { nodeId: ID(i + 1) }, content: [{ type: "text", text: `Ogledni odlomak broj ${i}.` }],
      })),
    },
  });
  editors.push(editor);
  return editor;
}

const viewportIs = (editor: Editor, viewport: { lo: number; hi: number } | null) =>
  editor.view.dispatch(editor.state.tr.setMeta(longChapterKey, { viewport }));
const placeholders = (editor: Editor) => Array.from(editor.view.dom.querySelectorAll<HTMLElement>(`.${LONG_CHAPTER_PLACEHOLDER_CLASS}`));
const topBlock = (editor: Editor, index: number) => editor.view.dom.children[index] as HTMLElement;

function caretIn(editor: Editor, index: number): void {
  let pos = 0;
  editor.state.doc.forEach((node, _o, i) => { if (i < index) pos += node.nodeSize; });
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, pos + 1)));
}

describe("long chapter placeholders", () => {
  it("shares one pending observer start across all paragraphs of a detached editor", () => {
    vi.useFakeTimers();
    const timers = vi.spyOn(globalThis, "setTimeout");
    try {
      const editor = editorOf(500, false);
      const retries = timers.mock.calls.filter(([, ms]) => ms === 50);
      expect(retries).toHaveLength(1);
      expect(FakeObserver.all).toHaveLength(0);
      // A detached editor may be mounted by React after several retries.
      vi.advanceTimersByTime(250);
      document.body.append(editor.view.dom);
      vi.advanceTimersByTime(50);
      expect(FakeObserver.all).toHaveLength(1);
    } finally {
      timers.mockRestore();
      vi.useRealTimers();
    }
  });

  it("collapses 500 paragraphs without resolving the path to each placeholder", () => {
    const editor = editorOf(500);
    const resolve = vi.spyOn(editor.state.doc, "resolve");
    try {
      viewportIs(editor, { lo: 0, hi: 3 });
      expect(placeholders(editor)).toHaveLength(495);
      expect(resolve.mock.calls.length).toBeLessThan(20);
    } finally {
      resolve.mockRestore();
    }
  });

  it("gives every box the height and the margins its own paragraph had", () => {
    const editor = editorOf(300);
    [...editor.view.dom.children].forEach((el, i) => {
      vi.spyOn(el, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 500, 20 + i));
      (el as HTMLElement).style.marginBottom = "8px";
    });
    viewportIs(editor, { lo: 0, hi: 3 });
    for (const index of [4, 5, 150, 298]) {
      const { paddingBottom, marginBottom } = topBlock(editor, index).style;
      expect([paddingBottom, marginBottom]).toEqual([`${20 + index}px`, "8px"]);
    }
  });

  it("remembers a paragraph without the page end drawn inside it, which can also break a line", () => {
    const editor = editorOf(300);
    const cut = topBlock(editor, 150);
    const end = document.createElement("span");
    end.setAttribute(LONG_CHAPTER_KEPT_ATTRIBUTE, "");
    cut.append(end);
    // With the page end: its own 200 px and one line of 25 px more.
    vi.spyOn(cut, "getBoundingClientRect").mockImplementation(() => new DOMRect(0, 0, 500, editor.view.dom.hasAttribute(LONG_CHAPTER_READING_ATTRIBUTE) ? 100 : 325));
    viewportIs(editor, { lo: 0, hi: 3 });
    expect(topBlock(editor, 150).style.paddingBottom).toBe("100px");
    expect([editor.view.dom.hasAttribute(LONG_CHAPTER_READING_ATTRIBUTE), editor.view.dom.style.minHeight]).toEqual([false, ""]);
  });

  it.each([false, true])("ignores page ends in empty boxes while remembering a real paragraph (also cut: %s)", (alsoCut) => {
    const editor = editorOf(300);
    viewportIs(editor, { lo: 145, hi: 155 });
    const far = topBlock(editor, 50);
    expect(far.classList.contains(LONG_CHAPTER_PLACEHOLDER_CLASS)).toBe(true);
    const end = document.createElement("span");
    end.setAttribute(LONG_CHAPTER_KEPT_ATTRIBUTE, "");
    far.append(end);
    const paragraph = topBlock(editor, 150);
    if (alsoCut) paragraph.append(end.cloneNode());
    const dom = editor.view.dom;
    const readings: boolean[] = [];
    vi.spyOn(paragraph, "getBoundingClientRect").mockImplementation(() => {
      const reading = dom.hasAttribute(LONG_CHAPTER_READING_ATTRIBUTE);
      readings.push(reading);
      return new DOMRect(0, 0, 500, alsoCut && !reading ? 325 : 100);
    });
    const height = vi.spyOn(dom, "offsetHeight", "get");
    viewportIs(editor, { lo: 0, hi: 3 });
    expect(readings).toEqual([alsoCut]);
    expect(height).toHaveBeenCalledTimes(alsoCut ? 1 : 0);
    expect(topBlock(editor, 150).style.paddingBottom).toBe("100px");
    expect(far.firstChild).toBe(end);
    expect(dom.hasAttribute(LONG_CHAPTER_READING_ATTRIBUTE)).toBe(false);
    expect(dom.style.minHeight).toBe("");
  });

  it("draws a page end that falls inside a far paragraph, and takes it away with the page end", () => {
    const editor = editorOf(300);
    const key = new PluginKey<number | null>("ends");
    editor.registerPlugin(new Plugin<number | null>({
      key,
      state: { init: () => null, apply: (tr, was) => tr.getMeta(key) === undefined ? was : tr.getMeta(key) as number | null },
      props: { decorations: (state) => {
        const pos = key.getState(state);
        return pos ? DecorationSet.create(state.doc, [Decoration.widget(pos, () => Object.assign(document.createElement("span"), { className: "end" }),
          { key: "end", [LONG_CHAPTER_KEEPS]: true })]) : null;
      } },
    }));
    viewportIs(editor, { lo: 0, hi: 3 });
    let inside = 0;
    editor.state.doc.forEach((_node, offset, index) => { if (index === 150) inside = offset + 5; });
    editor.view.dispatch(editor.state.tr.setMeta(key, inside));
    expect(topBlock(editor, 150).classList.contains(LONG_CHAPTER_PLACEHOLDER_CLASS)).toBe(true);
    expect(topBlock(editor, 150).querySelectorAll(".end")).toHaveLength(1);
    editor.view.dispatch(editor.state.tr.setMeta(key, null));
    expect(editor.view.dom.querySelectorAll(".end")).toHaveLength(0);
  });

  it("keeps a nested paragraph real when block positions change", () => {
    const element = document.createElement("div");
    document.body.append(element);
    const paragraph = (i: number) => ({
      type: "paragraph", attrs: { nodeId: ID(i + 1) }, content: [{ type: "text", text: "Stavak" }],
    });
    const editor = new Editor({
      element,
      extensions: [...createEditorExtensionsV4(), LongChapterWindow],
      content: { type: "doc", content: Array.from({ length: 250 }, (_, i) => i === 100
        ? { type: "box", attrs: { nodeId: ID(300), kind: "theorem" }, content: [paragraph(i)] }
        : paragraph(i)) },
    });
    editors.push(editor);
    viewportIs(editor, { lo: 0, hi: 3 });
    expect(topBlock(editor, 100).querySelector("p")?.textContent).toBe("Stavak");
    editor.view.dispatch(editor.state.tr.insertText("A", 1));
    viewportIs(editor, { lo: 101, hi: 103 });
    expect(topBlock(editor, 101).tagName).toBe("P");
    viewportIs(editor, { lo: 0, hi: 3 });
    expect(topBlock(editor, 101).classList.contains(LONG_CHAPTER_PLACEHOLDER_CLASS)).toBe(true);
    expect(topBlock(editor, 100).querySelector("p")?.textContent).toBe("Stavak");
  });

  it("draws a short document with real paragraphs only", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS - 1);
    viewportIs(editor, { lo: 0, hi: 0 });
    expect(placeholders(editor)).toHaveLength(0);
    expect(editor.view.dom.querySelectorAll("p")).toHaveLength(LONG_CHAPTER_MIN_BLOCKS - 1);
  });

  it("draws every paragraph real until the observer reports, then replaces the far ones by empty placeholders", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    expect(placeholders(editor)).toHaveLength(0);
    viewportIs(editor, { lo: 100, hi: 105 });
    const count = editor.state.doc.childCount;
    // realized: block 0 (first and caret), 1..3 (near the caret), 100..105 (viewport), the last
    expect(placeholders(editor)).toHaveLength(count - (1 + 3 + 6 + 1));
    expect(topBlock(editor, 50).className).toContain(LONG_CHAPTER_PLACEHOLDER_CLASS);
    expect(topBlock(editor, 50).textContent).toBe("");
    expect(topBlock(editor, 50).getAttribute("aria-label")).toBe(`${LABEL}: Ogledni odlomak broj 50.`);
    expect(topBlock(editor, 50).getAttribute("contenteditable")).toBe("false");
    expect(topBlock(editor, 102).tagName).toBe("P");
    expect(topBlock(editor, 102).textContent).toBe("Ogledni odlomak broj 102.");
  });

  it("turns the placeholder real in the transaction that moves the caret into it, and back when it leaves", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    expect(topBlock(editor, 150).className).toContain(LONG_CHAPTER_PLACEHOLDER_CLASS);
    caretIn(editor, 150);
    expect(topBlock(editor, 150).tagName).toBe("P");
    expect(topBlock(editor, 153).tagName).toBe("P");
    expect(topBlock(editor, 154).className).toContain(LONG_CHAPTER_PLACEHOLDER_CLASS);
    caretIn(editor, 20);
    expect(topBlock(editor, 150).className).toContain(LONG_CHAPTER_PLACEHOLDER_CLASS);
  });

  it("types into the caret's block without redrawing the placeholders, and the document keeps all the text", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    const far = topBlock(editor, 150);
    const json = JSON.stringify(editor.getJSON());
    caretIn(editor, 30);
    editor.view.dispatch(editor.state.tr.insertText("xyz"));
    expect(topBlock(editor, 150)).toBe(far);
    expect(editor.state.doc.child(30).textContent).toContain("xyz");
    expect(JSON.stringify(editor.getJSON())).not.toBe(json);
    expect(editor.state.doc.textContent).toContain("Ogledni odlomak broj 150.");
  });

  it("copies the text of placeholders in a selection (the clipboard is built from the document)", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, editor.state.doc.content.size - 1)));
    const slice = editor.state.selection.content();
    expect(slice.content.childCount).toBe(editor.state.doc.childCount);
    expect(slice.content.textBetween(0, slice.content.size, "\n")).toContain("Ogledni odlomak broj 150.");
  });

  it("draws everything again when the viewport is cleared (width change) and keeps no placeholder without an observer", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    expect(placeholders(editor).length).toBeGreaterThan(0);
    viewportIs(editor, null);
    expect(placeholders(editor)).toHaveLength(0);
    editors.forEach((e) => e.destroy());
    editors = [];
    vi.unstubAllGlobals();
    vi.stubGlobal("IntersectionObserver", undefined);
    const plain = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(plain, { lo: 0, hi: 0 });
    expect(placeholders(plain)).toHaveLength(0);
  });

  it("keeps the whole work drawn from beforeprint to afterprint, whatever the observer reports in between", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    const observer = FakeObserver.all[FakeObserver.all.length - 1]!;
    const sees = (index: number) => observer.callback([{ target: topBlock(editor, index), isIntersecting: true } as unknown as IntersectionObserverEntry], observer as unknown as IntersectionObserver);
    window.dispatchEvent(new Event("beforeprint"));
    expect(placeholders(editor)).toHaveLength(0);
    sees(0);
    expect(placeholders(editor)).toHaveLength(0);
    window.dispatchEvent(new Event("afterprint"));
    expect(longChapterKey.getState(editor.state)!.viewport).toEqual({ lo: 0, hi: 0 });
    expect(placeholders(editor).length).toBeGreaterThan(LONG_CHAPTER_MIN_BLOCKS / 2);
  });

  it("reports the blocks the observer sees as the viewport", () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    viewportIs(editor, { lo: 0, hi: 0 });
    const observer = FakeObserver.all[FakeObserver.all.length - 1]!;
    const target = topBlock(editor, 0);
    const second = topBlock(editor, 160);
    // block 160 is a placeholder: the observer reports it on the screen, the window follows
    observer.callback([{ target: second, isIntersecting: true } as unknown as IntersectionObserverEntry, { target, isIntersecting: false } as unknown as IntersectionObserverEntry], observer as unknown as IntersectionObserver);
    expect(longChapterKey.getState(editor.state)!.viewport).toEqual({ lo: 160, hi: 160 });
    expect(topBlock(editor, 160).tagName).toBe("P");
  });

  it("keeps observing after the plugins are reconfigured (registerPlugin recreates the plugin views)", async () => {
    const editor = editorOf(LONG_CHAPTER_MIN_BLOCKS + 50);
    editor.view.updateState(editor.state.reconfigure({ plugins: [...editor.state.plugins] }));
    await Promise.resolve();
    const observer = FakeObserver.all[FakeObserver.all.length - 1]!;
    observer.callback([{ target: topBlock(editor, 170), isIntersecting: true } as unknown as IntersectionObserverEntry], observer as unknown as IntersectionObserver);
    expect(longChapterKey.getState(editor.state)!.viewport).toEqual({ lo: 170, hi: 170 });
  });
});

it("preserves rendered content across the 199→200→199 threshold", () => {
  const editor = editorOf(199);
  const original = editor.state.doc;
  viewportIs(editor, { lo: 0, hi: 3 });
  expect(placeholders(editor)).toHaveLength(0);
  const end = original.content.size;
  const last = editor.schema.nodes.paragraph!.create({ nodeId: ID(200) }, editor.schema.text("Još jedan odlomak."));
  editor.view.dispatch(editor.state.tr.insert(end, last));
  expect(placeholders(editor)).toHaveLength(195);
  viewportIs(editor, { lo: 0, hi: 3 });
  expect(editor.state.doc.childCount).toBe(200);
  expect(placeholders(editor)).toHaveLength(195);
  editor.view.dispatch(editor.state.tr.delete(end, editor.state.doc.content.size));
  expect(placeholders(editor)).toHaveLength(0);
  viewportIs(editor, { lo: 0, hi: 3 });
  expect(editor.state.doc.eq(original)).toBe(true);
  expect(placeholders(editor)).toHaveLength(0);
  expect(editor.view.dom.querySelectorAll("p")).toHaveLength(199);
  expect(topBlock(editor, 100).textContent).toBe("Ogledni odlomak broj 100.");
  editor.view.dispatch(editor.state.tr.insert(end, last));
  editor.view.dispatch(editor.state.tr.delete(end, editor.state.doc.content.size));
  expect(placeholders(editor)).toHaveLength(0);
});
