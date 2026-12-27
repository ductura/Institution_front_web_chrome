// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { afterEach, describe, expect, it } from "vitest";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { createTocStore } from "../../../../../editor-core/src/outline/index";
import { onlyChapterPlugin, showOnlyChapter } from "../left/only-chapter";
import { workMap } from "./work-map";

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
