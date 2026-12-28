import type { Transaction } from "@tiptap/pm/state";
import { asFieldText } from "./source";

// Keep only the origin across the asynchronous image dialog. A synthetic event, a
// different file or a second dispatch cannot turn an ordinary edit into a paste.
export function imageFileSource(event: ClipboardEvent | DragEvent, file: File) {
  const transfer = "clipboardData" in event ? event.clipboardData : event.dataTransfer;
  if (!event.isTrusted || transfer?.files.length !== 1 || transfer.files[0] !== file || !file.type.startsWith("image/")) return null;
  const source = event.type;
  if (source !== "paste" && source !== "drop") return null;
  let used = false;
  return (tr: Transaction, pos: number, attachmentId: string): boolean => {
    if (used || !tr.docChanged || pos < 0 || pos >= tr.doc.content.size) return false;
    const node = tr.doc.nodeAt(pos);
    if (node?.type.name !== "image" || node.attrs.attachmentId !== attachmentId || !tr.mapping.invert().mapResult(pos, 1).deleted) return false;
    used = true;
    asFieldText(tr, source === "paste" ? { source, paste: { kind: "external", external: "other" } } : { source });
    return true;
  };
}
