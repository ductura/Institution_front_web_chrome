// ED-D-PRIHVATI: the accepted proofreading changes put into the work, after the student's click. One transaction,
// marked as an assistant's text, so the evidence keeps it as an event of its own (never as the student's typing).
// ED-D-VEZA: when every change is accepted and the corrected text is an exact, contiguous part of the answer, the
// whole sent text is replaced in one step by that text, so the transaction inserts exactly what the server records
// (`work.ai-transfer.post`, byte for byte, then `aiTransferText`); the insert waits for that record and carries its
// link. A partial insert, or one whose text is not part of the answer, goes in without a link.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";

import { asAiTransfer } from "@/editor";

import { acceptedEdits, decidable, type Decisions, type ProofreadPart } from "./proofread-hunks";

export type InsertOutcome = "inserted" | "nothing" | "changed" | "failed";

/** The record the server created for the text a transaction inserts (`work.ai-transfer.post`). */
export type AiTransferLink = { readonly aiTransferId: string; readonly aiTransferSha256: string };

/** Records a transfer of `text` from the answer `responseId`; null when the server did not record it. */
export type RecordTransfer = (responseId: string, text: string) => Promise<AiTransferLink | null>;

/** The insert, worked out against the work as it stands now. */
export type InsertPlan =
  | { readonly kind: "nothing" | "changed" }
  | {
      readonly kind: "ready";
      /** Changes that go in, as the student counts them. */
      readonly count: number;
      /** The exact text the one step inserts, when it may be recorded as a transfer; null goes in without a link. */
      readonly bindText: string | null;
      readonly apply: (link: AiTransferLink | null) => void;
    };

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

/**
 * A paragraph holds no line break (Enter opens a new paragraph), so a line break the answer brings becomes a
 * space; the text put in is always a state the editor can make itself.
 */
const inParagraph = (text: string) => text.replace(/[^\S\n]*\n\s*/g, " ");

/** A change still worth making once in the paragraph: not the same text, and no spaces added at its edges. */
const changes = (e: { from: number; to: number; remove: string; insert: string }, sent: string) =>
  e.insert !== e.remove && !(e.remove === "" && !/\S/.test(e.insert) && (e.from === 0 || e.to === sent.length));

/** Works out the insert of the accepted changes of `sent`, where it stands in the work now. */
export function planInsert(editor: Editor, sent: string, answer: string, parts: readonly ProofreadPart[], decisions: Decisions): InsertPlan {
  const accepted = acceptedEdits(parts, decisions);
  const edits = accepted.map((e) => ({ ...e, insert: inParagraph(e.insert) })).filter((e) => changes(e, sent));
  if (edits.length === 0) return { kind: "nothing" };
  const start = locateSent(editor.state.doc, sent);
  if (start === null) return { kind: "changed" };
  // Each change on its own keeps the marks (bold, italic, link) of the text around it.
  const eachEdit = (tr: Editor["state"]["tr"]) => {
    for (const e of edits) {
      if (e.insert === "") tr.delete(start + e.from, start + e.to);
      else tr.insertText(e.insert, start + e.from, start + e.to);
    }
  };
  let bindText: string | null = null;
  if (accepted.length === decidable(parts).length) {
    let corrected = sent;
    for (const e of edits) corrected = corrected.slice(0, e.from) + e.insert + corrected.slice(e.to);
    if (answer.includes(corrected)) bindText = corrected;
  }
  const whole = bindText;
  return {
    kind: "ready",
    count: edits.length,
    bindText,
    // A linked insert replaces the sent text in one step, so it inserts exactly the recorded text (the marks of
    // the first character carry over it); an unlinked one goes in change by change.
    apply: (link) => {
      const tr = editor.state.tr;
      if (link !== null && whole !== null) tr.insertText(whole, start, start + sent.length);
      else eachEdit(tr);
      asAiTransfer(tr, link).scrollIntoView();
      editor.view.dispatch(tr);
    },
  };
}
/**
 * Puts the accepted changes into the work. A text that may be recorded goes in only after the server recorded it,
 * with its link; if the server does not record it, nothing goes in. The work is checked again after the record,
 * since the student may have typed meanwhile.
 */
export async function insertAccepted(
  editor: Editor, sent: string, answer: string, responseId: string | null, parts: readonly ProofreadPart[], decisions: Decisions,
  record: RecordTransfer | null,
): Promise<{ readonly outcome: InsertOutcome; readonly count: number }> {
  if (editor.isDestroyed || !editor.isEditable) return { outcome: "failed", count: 0 };
  const plan = planInsert(editor, sent, answer, parts, decisions);
  if (plan.kind !== "ready") return { outcome: plan.kind, count: 0 };
  if (plan.bindText === null || responseId === null || record === null) {
    plan.apply(null);
    return { outcome: "inserted", count: plan.count };
  }
  const link = await record(responseId, plan.bindText);
  if (link === null) return { outcome: "failed", count: 0 };
  if (editor.isDestroyed) return { outcome: "changed", count: 0 };
  if (!editor.isEditable) return { outcome: "failed", count: 0 };
  const now = planInsert(editor, sent, answer, parts, decisions);
  if (now.kind !== "ready" || now.bindText !== plan.bindText) return { outcome: "changed", count: 0 };
  now.apply(link);
  return { outcome: "inserted", count: now.count };
}
