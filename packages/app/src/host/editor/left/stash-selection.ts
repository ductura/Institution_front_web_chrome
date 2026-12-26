import type { Editor } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { TextSelection } from "@tiptap/pm/state";
import { MAX_STASH_TEXT } from "./left-model";

type StashRead = { kind: "ready"; text: string } | { kind: "empty" | "embedded" | "complex" | "tooLong" };

// A device stash holds plain text. Never cut a block boundary, an inline object or a source link
// that textBetween would silently drop. Ordinary pasted text has only its paste id.
export function readStashRange(doc: ProseMirrorNode, from: number, to: number): StashRead {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || from > to || to > doc.content.size) return { kind: "complex" };
  if (from === to) return { kind: "empty" };
  const start = doc.resolve(from);
  if (!start.parent.isTextblock || !start.sameParent(doc.resolve(to))) return { kind: "complex" };
  if (to - from > MAX_STASH_TEXT) return { kind: "tooLong" };
  let plain = true, embedded = false;
  start.parent.nodesBetween(start.parentOffset, start.parentOffset + to - from, (node) => {
    if (!node.isText && node.isAtom) embedded = true;
    if (!node.isText || node.marks.some(mark => mark.type.name !== "paste" || mark.attrs.sourceId != null)) plain = false;
    return false;
  });
  if (embedded) return { kind: "embedded" };
  if (!plain) return { kind: "complex" };
  const text = doc.textBetween(from, to);
  return text.trim() === "" ? { kind: "empty" } : { kind: "ready", text };
}

export function readStashSelection(editor: Editor): StashRead {
  const { doc, selection } = editor.state;
  if (!(selection instanceof TextSelection)) return { kind: "complex" };
  return readStashRange(doc, selection.from, selection.to);
}
