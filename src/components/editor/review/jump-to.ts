import type { Editor } from "@tiptap/react";
import { blockPosition } from "@/editor";

import type { Finding } from "./checks";
import { findingRange } from "./model";

/** Puts the cursor in the block of the finding, found by its id now (not the position it was drawn with). */
export function jumpTo(editor: Editor, finding: Finding): boolean {
  if (editor.isDestroyed) return false;
  const pos = finding.blockId ? blockPosition(editor.state.doc, finding.blockId) : finding.pos < editor.state.doc.content.size ? finding.pos : null;
  if (pos === null) return false;
  const block = editor.state.doc.nodeAt(pos);
  if (!block) return false;
  // The focus comes first: ProseMirror scrolls only to a selection the page holds inside the editor.
  editor.view.focus();
  // A table or an image holds no text position of its own: the block itself is chosen, as a click on it does.
  if (block.isAtom) editor.chain().setNodeSelection(pos).scrollIntoView().run();
  else editor.chain().setTextSelection(findingRange(block, pos, finding) ?? pos + 1).scrollIntoView().run();
  return true;
}
