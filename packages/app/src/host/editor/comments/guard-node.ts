import type { Editor } from "@tiptap/core";
import { transportWithin } from "@/client/api";
import { listComments } from "@/client/comments";
import { isNodeId } from "@/domain/document";

type Scope = { documentId: string; current: () => boolean };
const scopes = new WeakMap<Editor, Scope>();

// The card host owns the session even when the comments panel is closed.
// A replacement mount must invalidate the previous read, including for the same document.
export function bindCommentScope(editor: Editor, scope: Scope) {
  scopes.set(editor, scope);
  return () => { if (scopes.get(editor) === scope) scopes.delete(editor); };
}

// Whole-block threads have no text decoration. Read their original places on demand,
// independently of the card's last poll and of any selection projected onto the sheet.
export async function canRemoveCommentNode(editor: Editor, nodeId: string): Promise<boolean> {
  const scope = scopes.get(editor);
  if (!scope?.documentId || !isNodeId(nodeId)) return false;
  const current = () => scopes.get(editor) === scope && !editor.isDestroyed && scope.current();
  if (!current()) return false;
  const same = (id: string) => id.toLowerCase() === nodeId.toLowerCase();
  try {
    const result = await listComments(scope.documentId, current, { fetchImpl: transportWithin(12_000) });
    return current() && result.kind === "ok" && result.threads.every((thread) =>
      thread.state === "resolved" || (!thread.invalidAnchor &&
        !(thread.place?.type === "node" && same(thread.place.nodeId)) &&
        !(thread.anchor && same(thread.anchor.nodeId)) &&
        !thread.also?.some((anchor) => same(anchor.nodeId))));
  } catch {
    return false;
  }
}
