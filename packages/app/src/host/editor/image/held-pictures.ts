import type { Editor } from "@tiptap/core";

/** SL-1: the hashes of the pictures in the text; the same bytes again take no more room. */
export function heldPictures(editor: Editor): ReadonlySet<string> {
  const held = new Set<string>();
  if (!editor.isDestroyed) editor.state.doc.descendants((node) => { const sha = node.attrs.attachmentSha256; if (typeof sha === "string") held.add(sha); });
  return held;
}
