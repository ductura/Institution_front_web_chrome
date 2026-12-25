"use client";

// Everything written beside the events of one work, read once, and the one draft being written. What was typed stays until it is
// saved or given up: through a refusal, a newer explanation from another tab and closing the window with all the items.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { createApi } from "../../../../../../src/client/api";
import { createEventDisputes, type EventDispute } from "../../../../../../src/client/event-disputes";
import { createEventExplanations, type EventExplanation } from "../../../../../../src/client/event-explanations";
import { contextsOf, problemOf, sendExplanation, trailsOf, type Draft, type Trail } from "./explanations";
import { eventNotesText as t } from "./messages.hr";

type Read<T> = { readonly kind: "loading" | "unread" } | { readonly kind: "ready"; readonly rows: readonly T[] };
export type Writing = { readonly draft: Draft; readonly busy: boolean; readonly error: string | null; readonly saved: boolean; readonly open: boolean };
export type EventNotes = {
  readonly trails: ReadonlyMap<string, Trail>;
  /** The supplements and disputes of a description, oldest first; one under an old place in a list names no certain event. */
  readonly amendments: readonly EventDispute[];
  readonly unread: boolean; readonly amendmentsUnread: boolean; readonly retry: () => void;
  readonly canWrite: boolean;
  readonly writing: (eventId: string) => Writing | undefined;
  readonly start: (eventId: string) => void;
  readonly write: (eventId: string, draft: Draft) => void;
  readonly stop: (eventId: string) => void;
  readonly save: (eventId: string) => Promise<void>;
};

const LOADING = { kind: "loading" } as const, UNREAD = { kind: "unread" } as const;
type State = { readonly id: string | undefined; readonly notes: Read<EventExplanation>; readonly amendments: Read<EventDispute>; readonly writing: Readonly<Record<string, Writing>> };
const fresh = (id: string | undefined): State => ({ id, notes: LOADING, amendments: LOADING, writing: {} });

export function useEventNotes(documentId: string | undefined, own: boolean): EventNotes {
  const [held, setHeld] = useState<State>(() => fresh(documentId));
  const [attempt, setAttempt] = useState(0);
  // Another work never shows this one's explanations, not even for the first moment.
  const state = held.id === documentId ? held : fresh(documentId);
  const sending = useRef(new Set<string>());
  const change = useCallback((next: (s: State) => Partial<State>) => {
    // An answer about a work that is no longer on screen is dropped.
    setHeld((s) => (s.id === documentId ? { ...s, ...next(s) } : s));
  }, [documentId]);
  const set = useCallback((eventId: string, next: Partial<Writing>) => change((s) => {
    const was = s.writing[eventId];
    return was === undefined ? {} : { writing: { ...s.writing, [eventId]: { ...was, ...next } } };
  }), [change]);

  useEffect(() => {
    setHeld((s) => (s.id === documentId ? s : fresh(documentId)));
    if (documentId === undefined) return;
    let live = true;
    const call = createApi();
    void createEventExplanations(call).list(documentId).then((r) => { if (live) change(() => ({ notes: r.kind === "ok" ? { kind: "ready", rows: r.rows } : UNREAD })); });
    void createEventDisputes(call).list(documentId).then((r) => { if (live) change(() => ({ amendments: r.kind === "ok" ? { kind: "ready", rows: r.disputes } : UNREAD })); });
    return () => { live = false; };
  }, [documentId, attempt, change]);

  const trails = useMemo(() => trailsOf(state.notes.kind === "ready" ? state.notes.rows : []), [state.notes]);
  const save = async (eventId: string): Promise<void> => {
    const { draft } = state.writing[eventId]!, now = trails.get(eventId)?.now ?? null;
    if (documentId === undefined || sending.current.has(eventId)) return;
    const problem = problemOf(draft, now);
    if (problem !== null || draft.context === null) return set(eventId, { error: t.problem[problem ?? "choose"] });
    sending.current.add(eventId);
    set(eventId, { busy: true, error: null });
    const result = await sendExplanation(createEventExplanations(createApi()), documentId, eventId, { ...draft, context: draft.context }, now);
    sending.current.delete(eventId);
    change((s) => {
      const was = s.writing[eventId]!;
      const rows = "rows" in result && result.rows !== undefined ? result.rows
        : "added" in result && result.added !== undefined && s.notes.kind === "ready" ? [...s.notes.rows, result.added] : null;
      return {
        ...(rows === null ? {} : { notes: { kind: "ready" as const, rows } }),
        writing: { ...s.writing, [eventId]: result.kind === "saved" ? { ...was, busy: false, open: false, saved: true } : { ...was, busy: false, error: t.failed[result.kind] } },
      };
    });
  };
  return {
    trails, save,
    amendments: state.amendments.kind === "ready" ? state.amendments.rows : [],
    unread: state.notes.kind === "unread", amendmentsUnread: state.amendments.kind === "unread",
    retry: () => { change(() => ({ notes: LOADING, amendments: LOADING })); setAttempt((n) => n + 1); },
    // What the newest explanation is must be known before one is written after it.
    canWrite: own && state.notes.kind === "ready",
    writing: (eventId) => state.writing[eventId],
    start: (eventId) => change((s) => {
      const was = s.writing[eventId], now = trails.get(eventId)?.now, only = contextsOf(eventId);
      // A draft that was left open in the other list goes on; a saved one starts from what is saved.
      const draft = was?.open ? was.draft : { context: now?.context ?? (only.length === 1 ? only[0]! : null), text: now?.text ?? "" };
      return { writing: { ...s.writing, [eventId]: { draft, busy: was?.busy ?? false, error: null, saved: false, open: true } } };
    }),
    write: (eventId, draft) => set(eventId, { draft, error: null }),
    stop: (eventId) => set(eventId, { open: false, error: null }),
  };
}
