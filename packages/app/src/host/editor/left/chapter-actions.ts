import type { Editor } from "@tiptap/core";

import { requestPanel } from "../../../../../../src/components/editor/layout-prefs/open-panel.ts";
import { askComment } from "../comments/ask-comment";
import { leftHr } from "./messages.hr";

/** Where a heading's subtree ends: the next heading of the same or a higher rank, else the end of the document. */
export function subtreeEnd(editor: Editor, from: number, level: number): number {
  let end = editor.state.doc.content.size;
  let found = false;
  editor.state.doc.forEach((node, offset) => {
    if (!found && offset > from && node.type.name === "heading" && Number(node.attrs.level) <= level) { end = offset; found = true; }
  });
  return end;
}

/** Prototype `hSub`: an empty heading one rank below the chapter, after its last line, with the cursor in it. */
export function addSubheading(editor: Editor, from: number, level: number): void {
  const end = subtreeEnd(editor, from, level);
  editor.chain().insertContentAt(end, { type: "heading", attrs: { level: Math.min(3, level + 1) } }).setTextSelection(end + 1).focus().run();
}

/** ED-48: opens Komentari with a new comment on the chapter's title; false when there is no title to stand on. Nothing is sent. */
export function askAboutChapter(editor: Editor, pos: number | null): boolean {
  const node = pos === null ? null : editor.state.doc.nodeAt(pos);
  if (!node || pos === null || node.textContent.trim() === "") return false;
  editor.chain().setTextSelection({ from: pos + 1, to: pos + node.nodeSize - 1 }).scrollIntoView().run();
  requestPanel("comments");
  askComment(leftHr.chapter.askMentorDraft(node.textContent.trim()));
  return true;
}
