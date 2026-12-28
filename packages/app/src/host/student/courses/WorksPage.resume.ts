"use client";

import { useContext, useEffect } from "react";
import { ReturnContext } from "../../shared/return-state";

// The signed-in shell survives the switch to a full-screen editor. Keep only the assignment
// id in this tab, keyed by its per-session visits object, never in the browser's persisted state.
const last = new WeakMap<object, string[]>();

export function useRememberWorkspace(visits: object | null, route: string | null) {
  useEffect(() => () => { if (visits) last.delete(visits); }, [visits]);
  useEffect(() => {
    if (!visits || !route) return;
    const id = /^\/student\/radni-prostor\/([^/]+)$/.exec(route)?.[1];
    if (!id) return;
    try {
      const current = decodeURIComponent(id);
      last.set(visits, [current, ...(last.get(visits) ?? []).filter(one => one !== current)].slice(0, 5));
    } catch { /* A malformed address is not a workspace. */ }
  }, [visits, route]);
}

export function useLastWorkspace() {
  const visits = useContext(ReturnContext);
  return visits ? last.get(visits)?.[0] : undefined;
}

export function useRecentWorkspaces() {
  const visits = useContext(ReturnContext);
  return visits ? last.get(visits) ?? [] : [];
}
