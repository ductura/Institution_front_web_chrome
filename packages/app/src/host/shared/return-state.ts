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

/** POKRET-M07: the row a person left the list from, by its key, and how far from the top of the window it stood. */
type Anchor = { row: string; offset: number; near: readonly string[]; group: string | null };

/** A row or a group head that is on the page and not folded away (a closed group's rows are not shown). */
function shown(el: Element | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || !el.isConnected || el.closest("[hidden]")) return false;
  const fold = el.closest("details:not([open])");
  return fold === null || el.closest("summary")?.parentElement === fold;
}

/**
 * The row a plain click on its own link leaves from, in a list that marks its rows `data-return-row` (and its groups
 * `data-return-group`). Any other click (a control inside the row, a link opened in a new tab) leaves no anchor.
 */
function anchorOf(event: Event): Anchor | null {
  if (!(event instanceof MouseEvent) || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return null;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  const row = link?.closest<HTMLElement>("[data-return-row]") ?? null;
  const key = row?.dataset.returnRow;
  if (!row || !key) return null;
  const group = row.closest<HTMLElement>("[data-return-group]");
  const scope = group?.parentElement ?? row.parentElement;
  const keys = [...(scope?.querySelectorAll<HTMLElement>("[data-return-row]") ?? [])].map((el) => el.dataset.returnRow ?? "");
  const at = keys.indexOf(key);
  // The nearest neighbours first, alternately after and before, for when the row itself is gone.
  const near: string[] = [];
  for (let step = 1; step < keys.length; step++) {
    for (const i of [at + step, at - step]) if (i >= 0 && i < keys.length && keys[i]) near.push(keys[i]!);
  }
  return { row: key, offset: row.getBoundingClientRect().top, near: near.slice(0, 12), group: group?.dataset.returnGroup ?? null };
}

const byKey = (name: "row" | "group", key: string) =>
  document.querySelector(`[data-return-${name}="${CSS.escape(key)}"]`);

/** Where the anchor stands now: the row itself, else its nearest shown neighbour, else its group's head. */
function place(anchor: Anchor): { el: HTMLElement; same: boolean } | null {
  const own = byKey("row", anchor.row);
  if (shown(own)) return { el: own, same: true };
  for (const key of anchor.near) {
    const el = byKey("row", key);
    if (shown(el)) return { el, same: false };
  }
  const group = anchor.group === null ? null : byKey("group", anchor.group);
  const head = group?.querySelector(":scope > summary") ?? group;
  return shown(head ?? null) ? { el: head as HTMLElement, same: false } : null;
}

/** Restore after the data arrives. Give expanding rows time to reach the saved
 * offset, but never pull the user back once they start moving on their own.
 * POKRET-M07: a list that marks its rows brings back the row that was left at the same height in the window, even
 * after the width changed; a row that is gone gives way to its nearest neighbour or its group, and focus returns
 * only to the row's own link, never to a control that is not there. */
export function ShellReturnScroll(){
  useReturnScroll(true,true);
  return null;
}
export function useReturnScroll(ready = true, fallback=false) {
  const visits = useContext(ReturnContext);
  useLayoutEffect(() => {
    if (!visits) return;
    const key = entry(true);
    if (!key) return;
    const values = visit(visits, key);
    // Route-specific restorers own their entry, even while their data is loading.
    if(!fallback)values.set("pageRestoresScroll",true);
    if(!ready||fallback&&values.has("pageRestoresScroll"))return;
    const saved = values.get("scrollY");
    const anchor = values.get("anchor") as Anchor | undefined;
    let restoring = (typeof saved === "number" && saved > 0) || anchor !== undefined;
    let observer: ResizeObserver | undefined;
    let focused = false;
    const stop = () => {
      restoring = false;
      observer?.disconnect();
      // The anchor serves one return only: after it, Back and Forward without a click bring back where the person
      // last stood, as before M07. A newer anchor (a click on another row) is a different object and stays.
      if (anchor !== undefined && values.get("anchor") === anchor) {
        values.delete("anchor");
        if (entry() === key) values.set("scrollY", window.scrollY);
      }
    };
    const target = (): number | null => {
      const at = anchor === undefined ? null : place(anchor);
      if (at !== null) {
        if (at.same && !focused) {
          focused = true;
          at.el.setAttribute("data-returned", "");
          const active = document.activeElement;
          if (active === null || active === document.body) at.el.querySelector<HTMLElement>('a[href]:not([tabindex="-1"])')?.focus({ preventScroll: true });
        }
        // A neighbour or the group head takes the left row's height in the window too, so the list does not jump.
        return Math.max(0, window.scrollY + at.el.getBoundingClientRect().top - anchor!.offset);
      }
      return typeof saved === "number" && saved > 0 ? saved : null;
    };
    const restore = () => {
      if (!restoring || entry() !== key || fallback&&values.has("pageRestoresScroll")) return;
      const y = target();
      if (y === null) return stop();
      window.scrollTo({ top: y, behavior: "instant" });
      if (Math.abs(window.scrollY - y) < 1) stop();
    };
    const remember = (event?: Event) => {
      if (restoring || entry() !== key || fallback&&values.has("pageRestoresScroll")) return;
      values.set("scrollY", window.scrollY);
      if (event?.type !== "click") return;
      const left = anchorOf(event);
      if (left !== null) values.set("anchor", left);
      else values.delete("anchor");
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
  }, [ready, visits, fallback]);
}
