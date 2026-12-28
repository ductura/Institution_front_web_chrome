import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { MAX_STASH_TEXT } from "./left-model";

type StashRead = { kind: "ready"; text: string } | { kind: "empty" | "embedded" | "complex" | "tooLong" };

// A device stash holds plain text. Never cut a partial block pair, an inline object or a source link
// that textBetween would silently drop. Ordinary pasted text has only its paste id.
export function readStashRange(doc: ProseMirrorNode, from: number, to: number): StashRead {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > to || to > doc.content.size) return { kind: "complex" };
  if (from === to) return { kind: "empty" };
  const start = doc.resolve(from);
  const end = doc.resolve(to);
  if (!start.parent.isTextblock) return { kind: "complex" };
  const several = !start.sameParent(end);
  if (several && (start.depth !== 1 || end.depth !== 1 || start.parentOffset !== 0 || end.parentOffset !== end.parent.content.size)) {
    return { kind: "complex" };
  }
  // ED-POB-84: stashTransaction restores one paragraph per line. Two structural positions become one newline.
  const breaks = several ? end.index(0) - start.index(0) : 0;
  if (to - from - breaks > MAX_STASH_TEXT) return { kind: "tooLong" };
  let plain = true, embedded = false;
  const check = (node: ProseMirrorNode) => {
    if (!node.isText && node.isAtom) embedded = true;
    if (!node.isText || node.marks.some(mark => mark.type.name !== "paste" || mark.attrs.sourceId != null)) plain = false;
    return false;
  };
  if (several) {
    for (let index = start.index(0); index <= end.index(0); index++) {
      const block = doc.child(index);
      if (block.type.name !== "paragraph" || block.marks.length > 0 ||
          Object.entries(block.attrs).some(([key, value]) => key !== "nodeId" && value != null)) return { kind: "complex" };
      block.forEach(check);
    }
  } else start.parent.nodesBetween(start.parentOffset, end.parentOffset, check);
  if (embedded) return { kind: "embedded" };
  if (!plain) return { kind: "complex" };
  const text = doc.textBetween(from, to, "\n");
  return text.trim() === "" ? { kind: "empty" } : { kind: "ready", text };
}

export function readStashSelection(editor: Editor): StashRead {
  const { doc, selection } = editor.state;
  if (!(selection instanceof TextSelection)) return { kind: "complex" };
  return readStashRange(doc, selection.from, selection.to);
}
