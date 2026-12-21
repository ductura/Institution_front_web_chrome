import { useCallback, useSyncExternalStore } from "react";
import type { SuggestionCommentOutcome } from "@/client/comments";
import type { CommentState } from "@/client/shown-versions";
import type { TextAnchor } from "@/domain/collaboration";
import type { BankKind } from "../comment-bank/model";

type Composer = {
  body: string;
  proposal: string;
  kind: BankKind | "";
  picked: TextAnchor | null;
  inPlan: boolean;
  busy: boolean;
  source?: string;
  error: { outcome: Exclude<SuggestionCommentOutcome, "ok">; withProposal: boolean; withKind?: boolean } | null;
};

// A pending write must stay locked even if the panel is temporarily replaced.
// Only the form subscribes, so typing does not rerender the manuscript.
function composer(kind: Composer["kind"]) {
  const empty: Composer = { body: "", proposal: "", picked: null, inPlan: false, kind, busy: false, error: null };
  let saved = empty;
  const listeners = new Set<() => void>();
  const replace = (next: Composer) => {
    saved = next;
    for (const listener of listeners) listener();
  };
  return {
    read: () => saved,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set: (patch: Partial<Composer>) => replace({ ...saved, ...patch }),
    clear: () => replace(empty),
  };
}

// A single, in-memory pair per authorized work. Never shared across tabs or persisted.
export function commentDrafts(documentId: string) {
  return { documentId, inline: composer(""), whole: composer("q") };
}
export type CommentDrafts = ReturnType<typeof commentDrafts>;

export function useComposer(store: CommentDrafts["inline"], revision: number | null, shown?: CommentState) {
  const state = useSyncExternalStore(store.subscribe, store.read, store.read);
  // Even an unconfirmed first keystroke has an origin. Never silently adopt
  // a later revision, including when a legacy server only knows its number.
  const source = JSON.stringify([revision, shown?.hash, shown?.submitted]);
  const changed = state.source !== undefined && state.source !== source;
  const write = useCallback((patch: Partial<Composer>) => {
    const saved = store.read();
    if (!saved.busy) store.set({ ...patch, source: saved.source ?? source });
  }, [store, source]);
  return { ...state, source, changed, write };
}
