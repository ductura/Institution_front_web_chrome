"use client";

import { useEffect, useState } from "react";

// A one-shot handoff to the destination list. Nothing goes into history,
// storage or the URL. The destination resolves the id against its own read.
const event = "ductura:search-selection";
let pending: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

export function targetRoleItem(id: string) {
  clearTimeout(timer);
  pending = null;
  if (!/^(user|student|adminCourse):/.test(id)) return;
  pending = id;
  timer = setTimeout(() => { pending = null; }, 15_000);
  window.dispatchEvent(new Event(event));
}

export function useRoleTarget(prefix: string) {
  const [hit, setHit] = useState<{ prefix: string; id: string } | null>(null);
  useEffect(() => {
    const take = () => {
      if (!pending?.startsWith(prefix)) return;
      setHit({ prefix, id: pending.slice(prefix.length) });
      pending = null;
      clearTimeout(timer);
    };
    take();
    window.addEventListener(event, take);
    return () => window.removeEventListener(event, take);
  }, [prefix]);
  return hit?.prefix === prefix ? hit : null;
}

export function focusHit(node: HTMLElement | null) {
  if (!node) return;
  node.tabIndex = -1;
  node.focus({ preventScroll: true });
  node.scrollIntoView?.({ block: "center" });
}
