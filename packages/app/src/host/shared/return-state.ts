"use client";

import { createContext, useContext, useLayoutEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";

type Visit = Map<string, unknown>;
type Visits = Map<string, Visit>;

// Keep only recent visits in this signed-in shell. A session change discards even
// the typed search strings. Neither the URL nor history.state stores their values.
export const ReturnContext = createContext<Visits | null>(null);
export function useVisits(session: object | null) {
  return useMemo(() => session ? new Map<string, Visit>() : null, [session]);
}

let serial = 0;
function entry(mark = false): string | undefined {
  if (typeof window === "undefined") return;
  const nav = "navigation" in window ? window.navigation as { currentEntry?: { key: string } } | undefined : undefined;
  const key = nav?.currentEntry?.key;
  if (key) return key;
  // Older browsers: preserve the router's own state when marking an entry.
  try {
    const saved = window.history.state;
    // A router can copy the previous state to a different route. Scope only
    // the in-memory key, keeping the route out of the history marker.
    const scoped = (id: string) => JSON.stringify([id, window.location.pathname, window.location.search]);
    if (typeof saved?.ducturaVisit === "string") return scoped(saved.ducturaVisit);
    if (!mark) return;
    const id = window.crypto?.randomUUID?.() ?? `v${Date.now()}-${++serial}`;
    window.history.replaceState({ ...saved, ducturaVisit: id }, "");
    return scoped(id);
  } catch {
    return;
  }
}

function visit(visits: Visits, key: string) {
  let values = visits.get(key);
  if (!values) {
    if (visits.size >= 24) visits.delete(visits.keys().next().value!);
    values = new Map<string, unknown>();
    visits.set(key, values);
  }
  return values;
}

/** Like useState, with the initial value restored on a same-tab Back or Forward. */
export function useReturnState<T>(field: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const visits = useContext(ReturnContext);
  const [value, set] = useState<T>(() => {
    const values = visits?.get(entry() ?? "");
    if (values?.has(field)) return values.get(field) as T;
    return typeof initial === "function" ? (initial as () => T)() : initial;
  });
  useLayoutEffect(() => {
    if (!visits) return;
    const key = entry(true);
    if (key) visit(visits, key).set(field, value);
  }, [visits, field, value]);
  return [value, set];
}

/** Restore after the data arrives. Give expanding rows time to reach the saved
 * offset, but never pull the user back once they start moving on their own. */
export function useReturnScroll(ready = true) {
  const visits = useContext(ReturnContext);
  useLayoutEffect(() => {
    if (!visits || !ready) return;
    const key = entry(true);
    if (!key) return;
    const values = visit(visits, key);
    const target = values.get("scrollY");
    let restoring = typeof target === "number" && target > 0;
    let observer: ResizeObserver | undefined;
    const stop = () => {
      restoring = false;
      observer?.disconnect();
    };
    const restore = () => {
      if (!restoring || typeof target !== "number" || entry() !== key) return;
      window.scrollTo({ top: target, behavior: "instant" });
      if (Math.abs(window.scrollY - target) < 1) stop();
    };
    const remember = () => {
      if (!restoring && entry() === key) values.set("scrollY", window.scrollY);
    };
    if (restoring) {
      restore();
      if (restoring && typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(restore);
        observer.observe(document.body);
      }
    }
    const timer = restoring ? window.setTimeout(stop, 2000) : undefined;
    const inputs = ["wheel", "touchstart", "keydown", "pointerdown"];
    for (const event of inputs) window.addEventListener(event, stop, { passive: true });
    window.addEventListener("scroll", remember, { passive: true });
    window.addEventListener("click", remember, true);
    return () => {
      stop();
      window.clearTimeout(timer);
      for (const event of inputs) window.removeEventListener(event, stop);
      window.removeEventListener("scroll", remember);
      window.removeEventListener("click", remember, true);
    };
  }, [ready, visits]);
}
