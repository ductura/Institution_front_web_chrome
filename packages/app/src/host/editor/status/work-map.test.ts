// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { createTocStore } from "../../../../../editor-core/src/outline/index";
import { onlyChapterPlugin, showOnlyChapter } from "../left/only-chapter";
import { WorkMap } from "./WorkMap";
import { workMap } from "./work-map";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

const heading = (level: number, text: string): JSONContent => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
const paragraph = (text: string): JSONContent => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] });
let editor: Editor;
afterEach(() => editor?.destroy());

function openWork(content: JSONContent[]) {
  editor = new Editor({ element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS,
    extensions: createEditorExtensionsV4(), content: { type: "doc", content } });
  editor.registerPlugin(onlyChapterPlugin());
}

describe("IDE-V8 work map", () => {
  it("counts paragraphs before a heading and empty ones without inventing target lengths", () => {
    openWork([paragraph(""), heading(1, "Prvi"), paragraph("Dva-tri koraka"), paragraph("Kraj")]);
    const map = workMap(editor.state);
    expect(map.count).toBe(3);
    expect(map.longest).toBe(2);
    expect(map.chapters.map((c) => c.blocks.map((b) => b.words))).toEqual([[0], [2, 1]]);
    for (const { blocks } of map.chapters) {
      for (const block of blocks) expect(editor.state.doc.nodeAt(block.pos)?.textContent).toBe(block.preview);
    }
  });

  it("previews and navigates a long chapter without reading unrelated paragraphs again", () => {
    openWork(Array.from({ length: 200 }, (_, i) => paragraph(`Tekst ${i}.`)));
    const map = workMap(editor.state);
    const middle = map.chapters[0]!.blocks[100]!;
    const original = middle.preview;
    let reads = 0;
    Object.defineProperty(middle, "preview", { get() { reads++; return original; } });
    const mount = document.body.appendChild(document.createElement("div"));
    const root = createRoot(mount);
    try {
      act(() => root.render(createElement(WorkMap, { map, onPick: () => {}, onBack: () => {}, onClose: () => {} })));
      const buttons = mount.querySelectorAll<HTMLButtonElement>("[data-block]");
      const first = buttons[0]!, last = buttons[199]!;
      act(() => first.focus());
      expect(reads).toBeGreaterThan(0);
      reads = 0;
      act(() => { last.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
      expect(mount.textContent).toContain("Tekst 199.");
      expect(document.activeElement).toBe(first);
      expect(first.tabIndex).toBe(0);
      expect(last.tabIndex).toBe(-1);
      act(() => { last.dispatchEvent(new MouseEvent("mouseout", { bubbles: true })); });
      expect(mount.textContent).toContain("Tekst 0.");
      act(() => { first.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })); });
      expect(document.activeElement).toBe(last);
      expect(mount.querySelector("[data-preview]")).toBe(last);
      expect(mount.querySelectorAll('[data-block][tabindex="0"]')).toHaveLength(1);
      expect(last.tabIndex).toBe(0);
      expect(reads).toBe(0);
    } finally { act(() => root.unmount()); mount.remove(); }
  });

  it("invalidates old positions on edits, but keeps them across selection changes", () => {
    openWork([paragraph("Tekst")]);
    const map = workMap(editor.state);
    editor.commands.setTextSelection({ from: 1, to: 4 });
    expect(map.current(editor.state)).toBe(true);
    editor.view.dispatch(editor.state.tr.insertText("Novi ", 1));
    expect(map.current(editor.state)).toBe(false);
    expect(workMap(editor.state).longest).toBe(2);
  });

  it("excludes hidden chapters from previews, scale and targets even on a meta-only change", () => {
    openWork([heading(1, "Uvod"), paragraph("Jedan"), heading(2, "Tema"), paragraph("Dva tri"),
      heading(1, "Kraj"), paragraph("Četiri pet šest")]);
    const all = workMap(editor.state);
    const entries = createTocStore(editor).getSnapshot().entries;
    showOnlyChapter(editor, entries[0]!.key);
    expect(all.current(editor.state)).toBe(false);
    const first = workMap(editor.state);
    expect(first.chapters.map((c) => c.title)).toEqual(["Uvod", "Uvod › Tema"]);
    expect(first.longest).toBe(2);
    showOnlyChapter(editor, entries[1]!.key);
    expect(first.current(editor.state)).toBe(false);
    const sub = workMap(editor.state);
    expect(sub.count).toBe(1);
    expect(sub.chapters[0]!.title).toBe("Tema");
    expect(sub.chapters[0]!.blocks[0]!.pos).toBe(all.chapters[1]!.blocks[0]!.pos);
  });
});
