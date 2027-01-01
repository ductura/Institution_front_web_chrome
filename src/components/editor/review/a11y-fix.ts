import type { Editor } from "@tiptap/react";
import { blockPosition } from "@/editor";

import { MAX_IMAGE_ALT_CODE_POINTS } from "../../../../packages/editor-core/src/document/document/schema";
import { undelimited } from "./a11y";
import type { Finding } from "./checks";

/** A picture without a title needs words only its author has; the other accessibility findings are put right at once. */
export const canFix = (finding: Finding): boolean => finding.kind === "a11y" && finding.note !== "alt";

/** "Popravi": one edit of the block the finding is in, so one undo takes it back. False when the block changed. */
export function fixFinding(editor: Editor, finding: Finding): boolean {
  if (editor.isDestroyed || !editor.isEditable || !canFix(finding)) return false;
  const pos = finding.blockId ? blockPosition(editor.state.doc, finding.blockId) : finding.pos;
  const node = pos === null || pos >= editor.state.doc.content.size ? null : editor.state.doc.nodeAt(pos);
  if (pos === null || !node) return false;
  const [what, level] = finding.note.split(":");
  const attrs = node.attrs as Record<string, unknown>;
  if (what === "header") return editor.chain().updateBlockAtomAt(pos, { header: true }).run();
  if (what === "math") {
    const tex = undelimited(String(attrs["tex"]));
    return tex !== null && editor.chain().updateBlockAtomAt(pos, { tex }).run();
  }
  return editor.chain().command(({ tr, state }) => {
    // The block-atom command knows only the older fields, so the alternative is written as the image dialog writes it.
    if (what === "altFromTitle") {
      const alt = [...String(attrs["title"]).trim()].slice(0, MAX_IMAGE_ALT_CODE_POINTS).join("");
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, alt });
      return true;
    }
    if (what === "level" && node.type.name === "heading") {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, level: Number(level) });
      return true;
    }
    const mark = what === "lang" ? state.schema.marks["lang"] : undefined;
    if (!mark) return false;
    // Only the words with no language yet: a quotation already marked as another language keeps its mark.
    node.descendants((child, at) => {
      if (child.isText && !mark.isInSet(child.marks)) tr.addMark(pos + 1 + at, pos + 1 + at + child.nodeSize, mark.create({ lang: "en" }));
    });
    return true;
  }).run();
}
