// Synthetic ports for the suggestion host tests; the provider's real save boundary is tested separately.
import { createHash } from "node:crypto";
import type { EditorState, Transaction } from "@tiptap/pm/state";
import { tiptapToCanonical } from "../../../editor-core/src/editor/interop.ts";
import { canonicalizeJcs } from "../../../editor-core/src/document/forensics/jcs.ts";
import type { IsolatedEdit, IsolatedEditContext, EditBoundary } from "../../../../src/components/editor/isolated-edit.ts";
import type { AcceptedProposal } from "../../src/host/editor/comments/suggestions-port";

export const SUGGESTION_ID = "cccccccc-0000-4000-8000-000000000001";
export const SUGGESTION_NODE = "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6";
export const SUGGESTION_BEFORE = "Tema je kućno kompostiranje u gradu";
export const SUGGESTION_REPLACEMENT = "kompostiranje u kućanstvu";

export function acceptedSuggestion(text = SUGGESTION_BEFORE): AcceptedProposal {
  const quote = "kućno kompostiranje";
  const start = text.indexOf(quote);
  const document = (value: string) => ({ schemaVersion: 1, nodes: [{ type: "paragraph", id: SUGGESTION_NODE,
    children: [{ type: "text", text: value, marks: [] }] }] });
  return {
    suggestionId: SUGGESTION_ID, state: "accepted",
    baseHash: createHash("sha256").update(canonicalizeJcs(document(text))).digest("hex"),
    text: canonicalizeJcs(document(text.slice(0, start) + SUGGESTION_REPLACEMENT + text.slice(start + quote.length))),
    change: { source: "teacher-suggestion", suggestionId: SUGGESTION_ID, nodeId: SUGGESTION_NODE,
      start, end: start + quote.length, removed: quote, inserted: SUGGESTION_REPLACEMENT },
  };
}

/** Projects the real PM transaction; a changed document during the request invalidates the boundary. */
export function isolatedSuggestionEdit(editorValue: unknown, options: { pending?: boolean; refused?: boolean; calls?: string[] } = {}): IsolatedEdit {
  const editor = editorValue as { state: EditorState; isDestroyed: boolean; view: { dispatch(tr: Transaction): void } };
  // The host observes all document transactions, including an edit followed by Undo.
  // Its small PM-only test editors expose the same event surface as the real editor.
  if (!("on" in editor)) {
    type Listener = (event: { editor: typeof editor; transaction: Transaction; appendedTransactions: Transaction[] }) => void;
    const listeners = new Map<string, Set<Listener>>();
    Object.assign(editor, {
      on(name: string, listener: Listener) {
        const group = listeners.get(name) ?? new Set<Listener>();
        group.add(listener); listeners.set(name, group); return editor;
      },
      off(name: string, listener: Listener) { listeners.get(name)?.delete(listener); return editor; },
    });
    const dispatch = editor.view.dispatch;
    editor.view.dispatch = (transaction) => {
      dispatch(transaction);
      const event = { editor, transaction, appendedTransactions: [] };
      listeners.get("transaction")?.forEach((listener) => listener(event));
      if (transaction.docChanged) listeners.get("update")?.forEach((listener) => listener(event));
    };
  }
  return {
    async run(operation, flags) {
      options.calls?.push(flags?.publishBefore ? "confirmed-live-before" : "evidence-before");
      if (options.refused) return { kind: "unavailable", applied: false };
      const doc = editor.state.doc;
      const beforeDoc = tiptapToCanonical(doc.toJSON());
      if (!beforeDoc.ok) throw new Error("invalid test document");
      const before: EditBoundary = { document: beforeDoc.doc, revision: 6, localSeq: 6, segmentHash: "a".repeat(64) };
      let applied = false;
      const current = () => !editor.isDestroyed && editor.state.doc === doc;
      const context: IsolatedEditContext = {
        editor: editor as never, before, current,
        // This synchronous fixture has no retained writer lifetime; real recovery uses the v4 journal tests.
        resume: async () => ({ kind: "unavailable", applied }),
        project: (tr) => { const result = tiptapToCanonical(tr.doc.toJSON()); return result.ok ? result.doc : null; },
        apply: (tr) => {
          if (applied || !current()) return false;
          editor.view.dispatch(tr);
          applied = true;
          options.calls?.push("isolated-edit");
          return true;
        },
      };
      const value = await operation(context);
      if (!applied) return { kind: "unchanged", value, before };
      const saved = tiptapToCanonical(editor.state.doc.toJSON());
      if (!saved.ok) throw new Error("invalid test result");
      const after: EditBoundary = { document: saved.doc, revision: 7, localSeq: 7, segmentHash: "b".repeat(64) };
      if (options.pending) return { kind: "pending", value, before, target: after, receipt: async () => "waiting" };
      options.calls?.push("confirmed-after");
      return { kind: "confirmed", value, before, after };
    },
  };
}
