import { useCallback, useSyncExternalStore } from "react";
import type { PlacedBlock } from "./placed-blocks";
import type { ReplyOutcome, SuggestionCommentOutcome } from "@/client/comments";
import type { CommentState } from "@/client/shown-versions";
import type { TextAnchor } from "@/domain/collaboration";
import type { BankKind } from "../comment-bank/model";
import { unsentHr } from "../../shared/unsent/messages.hr";
import type { UnsentSource } from "../../shared/unsent/unsent-text";

type Composer = {
  dialogOpen: boolean;
  body: string;
  proposal: string;
  kind: BankKind | "";
  block: PlacedBlock | null; picked: TextAnchor | null;
  inPlan: boolean;
  busy: boolean;
  source?: string;
  error: { outcome: Exclude<SuggestionCommentOutcome, "ok">; withProposal: boolean; withKind?: boolean } | null;
};

// A pending write must stay locked even if the panel is temporarily replaced.
// Only the form subscribes, so typing does not rerender the manuscript.
function draftStore<T extends object>(empty: T) {
  let saved = empty;
  const listeners = new Set<() => void>();
  const replace = (next: T) => {
    saved = next;
    for (const listener of listeners) listener();
  };
  return {
    read: () => saved,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set: (patch: Partial<T>) => replace({ ...saved, ...patch }),
    clear: () => replace(empty),
  };
}

function composer(kind: Composer["kind"]) {
  return draftStore<Composer>({ dialogOpen: false, body: "", proposal: "", picked: null, block: null, inPlan: false, kind, busy: false, error: null });
}

type Reply = { draft: string; replying: boolean; busy: boolean; error: Exclude<ReplyOutcome, "ok"> | null };

// In memory for this authorized work only. Thread numbers can be reused.

export function commentDrafts(documentId: string) {
  const replies = new Map<string, ReturnType<typeof draftStore<Reply>>>();
  const reply = (id: string) => {
    let store = replies.get(id);
    if (!store) {
      store = draftStore<Reply>({ draft: "", replying: false, busy: false, error: null });
      replies.set(id, store);
    }
    return store;
  };
  const inline = composer("");
  const whole = composer("q");
  /** Whether a comment or a reply not sent yet says this. It is only given back to copy: a field does not say its thread. */
  const held: UnsentSource = (text) => [inline.read(), whole.read()].some(({ body, proposal }) => body === text || proposal === text)
    || [...replies.values()].some((store) => store.read().draft === text) ? { fill: false, about: unsentHr.comment } : null;
  return { documentId, inline, whole, reply, held };
}
export type CommentDrafts = ReturnType<typeof commentDrafts>;

export function useComposer(store: CommentDrafts["inline"], revision: number | null, shown?: CommentState) {
  const state = useSyncExternalStore(store.subscribe, store.read, store.read);
  // Even an unconfirmed first keystroke has an origin. Never silently adopt
  // a later revision, including when a legacy server only knows its number.
  const source = JSON.stringify([revision, shown?.hash, shown?.submitted, shown?.shared]);
  const changed = state.source !== undefined && state.source !== source;
  const write = useCallback((patch: Partial<Composer>) => {
    const saved = store.read();
    if (!saved.busy) store.set({ ...patch, source: saved.source ?? source });
  }, [store, source]);
  return { ...state, source, changed, write };
}
