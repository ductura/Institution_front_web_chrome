// ED-D-PRIHVATI: the accepted proofreading changes put into the work, after the student's click. One transaction,
// marked as an assistant's text, so the evidence keeps it as an event of its own (never as the student's typing).
// It goes in without a transfer record: the binding (`work.ai-transfer.post`) waits for the server to accept
// evidence segment v4.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

import { AI_TRANSFER_META } from "@/editor";

import { acceptedEdits, type Decisions, type ProofreadPart } from "./proofread-hunks";

export type InsertOutcome = "inserted" | "nothing" | "changed";

/**
 * Where the sent text is in the work: the one paragraph (text only, no citation, footnote or formula inside)
 * that holds it exactly once, and no other paragraph holding it. Null when it is not there, or not only once.
 */
export function locateSent(doc: PmNode, sent: string): number | null {
  if (sent === "") return null;
  let found: number | null = null;
  let count = 0;
  doc.descendants((node, pos) => {
    if (count > 1) return false;
    if (!node.isTextblock) return true;
    const text = node.textContent;
    const at = text.indexOf(sent);
    if (at === -1) return false;
    count += text.indexOf(sent, at + 1) === -1 ? 1 : 2;
    let textOnly = true;
    node.forEach((child) => { if (!child.isText) textOnly = false; });
    found = textOnly ? pos + 1 + at : null;
    return false;
  });
  return count === 1 ? found : null;
}

/** Applies the accepted changes to the sent text where it stands in the work, in one transaction. */
export function insertAccepted(editor: Editor, sent: string, parts: readonly ProofreadPart[], decisions: Decisions): InsertOutcome {
  const edits = acceptedEdits(parts, decisions);
  if (edits.length === 0) return "nothing";
  const start = locateSent(editor.state.doc, sent);
  if (start === null) return "changed";
  const tr = editor.state.tr;
  for (const e of edits) {
    if (e.insert === "") tr.delete(start + e.from, start + e.to);
    else tr.insertText(e.insert, start + e.from, start + e.to);
  }
  tr.setMeta(AI_TRANSFER_META, null).scrollIntoView();
  editor.view.dispatch(tr);
  return "inserted";
}
