// ORIG-VRSTA-WEB: what the left panel writes into the text. The skeleton's title and chapters are the application's and
// keep no kind of origin; a stash item put back is text restored from the device's storage, so it deliberately stays
// `unknown_input` (it is not typed here and the application cannot vouch for it).
import type { Editor } from "@tiptap/core";

import { appChange } from "@/components/editor/origin/origin-tracker";

import type { Skeleton } from "../assist/wizard";

/**
 * "Započnite rad": a work that already has a title keeps it; an empty one takes the typed title; only a work without
 * one gets a new heading. The chapters go to the end first, so the position of the title above them does not move.
 * False when the editor refuses the content.
 */
export function insertSkeleton(editor: Editor, skeleton: Skeleton): boolean {
  const title: { at: number | null; empty: boolean } = { at: null, empty: false };
  editor.state.doc.forEach((node, offset) => {
    if (title.at === null && node.type.name === "heading" && Number(node.attrs.level) === 1) { title.at = offset; title.empty = node.textContent.trim() === ""; }
  });
  const chapterNodes = skeleton.chapters.flatMap((name) => [{ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: name }] }, { type: "paragraph" }]);
  const titleNode = skeleton.title === "" || title.at !== null ? [] : [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: skeleton.title }] }];
  const chain = editor.chain().command(appChange()).insertContentAt(editor.state.doc.content.size, [...titleNode, ...chapterNodes]);
  if (title.at !== null && title.empty && skeleton.title !== "") chain.insertContentAt(title.at + 1, skeleton.title);
  return chain.run();
}

/** "Vrati": puts a stashed text at the caret. Deliberately without a kind: it comes back from the device's storage. */
export function restoreStashed(editor: Editor, text: string): boolean {
  // A snippet such as "<p>" is literal text, never HTML.
  const before = editor.state.doc;
  // A transaction filter can refuse the insertion even when the command succeeds.
  return editor.chain().insertContent({ type: "text", text }).focus().run() && editor.state.doc !== before;
}
