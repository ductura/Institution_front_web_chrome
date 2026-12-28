// @vitest-environment jsdom
import { Editor, type JSONContent } from "@tiptap/core";
import { undoDepth } from "@tiptap/pm/history";
import { afterEach, expect, it } from "vitest";
import { V4_CORE_EXTENSIONS } from "../../../../../editor-core/src/editor/extensions-v4";
import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema";
import { createTocStore } from "../../../../../editor-core/src/outline/index";
import { onlyChapterPlugin, showOnlyChapter } from "../left/only-chapter";
import { jumpToMarker, markerHits, markerTarget } from "./marker-jump";

const gold = "#f2d24b", blue = "#b5d5f2";
function marked(text: string, color = gold, bold = false): JSONContent {
  return { type: "text", text, marks: [...(bold ? [{ type: "bold" }] : []), { type: "highlight", attrs: { color } }] };
}
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: "paragraph", content });
const heading = (text: string): JSONContent => ({ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text }] });
let current: Editor | undefined;
afterEach(() => { current?.destroy(); current = undefined; });

function open(...content: JSONContent[]) {
  const editor = new Editor({
    element: document.createElement("div"), enableCoreExtensions: V4_CORE_EXTENSIONS, extensions: createEditorExtensionsV4(),
    content: { type: "doc", content }, editorProps: { handleScrollToSelection: () => true },
  });
  current = editor;
  return editor;
}

it("joins adjacent runs of one colour across formatting, never across a gap, another colour or a paragraph", () => {
  const editor = open(paragraph(marked("A"), marked("B", gold, true), marked("C", blue), marked("D"),
    { type: "text", text: " " }, marked("E")), paragraph(marked("F")));
  const hits = markerHits(editor.state);
  expect(hits.get(gold)).toEqual([{ from: 1, to: 3 }, { from: 4, to: 5 }, { from: 6, to: 7 }, { from: 9, to: 10 }]);
  expect(hits.get(blue)).toEqual([{ from: 3, to: 4 }]);
});

it("wraps in both directions without writing, recolouring or adding an undo step", () => {
  const editor = open(paragraph(marked("A"), marked("B", blue), marked("C")));
  const before = editor.state.doc;
  for (const [direction, from] of [["next", 1], ["next", 3], ["next", 1], ["previous", 3], ["previous", 1]] as const) {
    expect(jumpToMarker(editor, gold, direction)).toBe(true);
    expect(editor.state.selection.from).toBe(from);
    expect(editor.state.selection.to).toBe(from + 1);
    expect(editor.state.doc).toBe(before);
  }
  expect(undoDepth(editor.state)).toBe(0);
});

it("resolves again after edits and leaves the selection where it is when the last marker is gone", () => {
  const editor = open(paragraph(marked("A")));
  expect(markerTarget(editor.state, gold, "next")).toBeDefined();
  editor.view.dispatch(editor.state.tr.removeMark(1, 2, editor.schema.marks.highlight!));
  const selection = editor.state.selection;
  expect(jumpToMarker(editor, gold, "next")).toBe(false);
  expect(editor.state.selection).toBe(selection);
});

it("includes only the visible chapter and restores all colours when it closes", () => {
  const editor = open(heading("Prvo"), paragraph(marked("A")), heading("Drugo"), paragraph(marked("B", blue)));
  editor.registerPlugin(onlyChapterPlugin());
  const second = createTocStore(editor).getSnapshot().entries[1]!;
  showOnlyChapter(editor, second.key);
  expect([...markerHits(editor.state).keys()]).toEqual([blue]);
  expect(markerTarget(editor.state, gold, "previous")).toBeUndefined();
  showOnlyChapter(editor, null);
  expect([...markerHits(editor.state).keys()]).toEqual([gold, blue]);
});
