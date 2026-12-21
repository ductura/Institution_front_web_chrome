"use client";

// ARH-W1: a list with actions. A refresh keeps the last good data (and so the forms under it), and the outcome of an
// action is held beside the list, not inside its "loaded" branch, so a failed refresh cannot hide a known success.
import { useCallback, useEffect, useRef, useState } from "react";

import type { AnyAnswer, Refusal, WriteOutcome } from "./write-outcome";

/** The same shape the pages' reads already return. */
export type ListRead<T> = { kind: "ok"; value: T } | { kind: "signedOut" | "denied" | "unavailable" };
/** `stale`: the last refresh failed, so this is the last loaded state. */
export type ListState<T> = { kind: "loading" } | { kind: "ok"; value: T; stale: boolean } | { kind: "signedOut" | "denied" | "unavailable" };

/** The page's own words for one action; the shared ones otherwise. `refused` may answer only some refusals. */
export type ActionTexts = { done?: string; refused?: (refusal: Refusal) => string | undefined };
export type ShownOutcome = ({ kind: "done" | "unconfirmed" | "checked" | "reloaded" } | Refusal) & { id: number; texts: ActionTexts };

export type ActionList<T> = {
  list: ListState<T>;
  /** An action is being sent. */
  busy: boolean;
  refreshing: boolean;
  outcome: ShownOutcome | null;
  /** Reads again; true when the data is fresh. */
  refresh: () => Promise<boolean>;
  /** Sends one action at a time; null when another one is still being sent. */
  act: <R extends AnyAnswer>(write: () => Promise<WriteOutcome<R>>, texts?: ActionTexts) => Promise<WriteOutcome<R> | null>;
  /** The button beside the outcome: reads again and says so. */
  check: () => Promise<void>;
  clear: () => void;
};

/** Reads on mount. A page that changes its subject gives the component a `key`, so nothing of the old one stays. */
export function useActionList<T>(read: () => Promise<ListRead<T>>): ActionList<T> {
  const [list, setList] = useState<ListState<T>>({ kind: "loading" });
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [outcome, setOutcome] = useState<ShownOutcome | null>(null);
  const latest = useRef(read);
  useEffect(() => { latest.current = read; });
  const newest = useRef(0);
  const shown = useRef(0);
  const sending = useRef(false);

  const refresh = useCallback(async () => {
    const turn = ++newest.current;
    setRefreshing(true);
    let next: ListRead<T>;
    try { next = await latest.current(); } catch { next = { kind: "unavailable" }; }
    if (turn !== newest.current) return false;
    setRefreshing(false);
    setList((last) => {
      if (next.kind === "ok") return { kind: "ok", value: next.value, stale: false };
      // Signed out or without the right: the data must not stay on the screen.
      return next.kind === "unavailable" && last.kind === "ok" ? { ...last, stale: true } : { kind: next.kind };
    });
    return next.kind === "ok";
  }, []);
  useEffect(() => { void refresh(); return () => { newest.current += 1; }; }, [refresh]);

  const act = useCallback(async <R extends AnyAnswer>(write: () => Promise<WriteOutcome<R>>, texts: ActionTexts = {}) => {
    if (sending.current) return null;
    sending.current = true;
    setBusy(true);
    setOutcome(null);
    let result: WriteOutcome<R>;
    try { result = await write(); } catch { result = { kind: "unconfirmed" }; }
    sending.current = false;
    setBusy(false);
    const id = ++shown.current;
    setOutcome(result.kind === "refused" ? { ...result, id, texts } : { kind: result.kind, id, texts });
    // The outcome is already known and shown; the refresh only brings the list up to it.
    if (result.kind !== "refused" || result.status === 404 || result.status === 409) void refresh();
    return result;
  }, [refresh]);

  const check = useCallback(async () => {
    const before = shown.current;
    // A newer action has its own outcome, which this answer must not replace.
    if (!(await refresh()) || shown.current !== before || sending.current) return;
    const id = ++shown.current;
    setOutcome((last) => ({ kind: last?.kind === "unconfirmed" ? "checked" : "reloaded", id, texts: {} }));
  }, [refresh]);

  const clear = useCallback(() => setOutcome(null), []);
  return { list, busy, refreshing, outcome, refresh, act, check, clear };
}
