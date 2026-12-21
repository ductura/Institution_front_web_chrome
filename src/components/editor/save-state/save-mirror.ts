"use client";

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";

/** During navigation the previous status bar can still update or unmount after
 * its successor appears. The last mounted bar owns the top bar until it leaves. */
export function createSaveMirror<T>() {
  const sources = new Map<object, T>();
  const listeners = new Set<() => void>();
  let current: T | null = null;

  function refresh() {
    const next = Array.from(sources.values()).at(-1) ?? null;
    if (current === next) return;
    current = next;
    listeners.forEach(listener => listener());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }

  function usePublish(value: T) {
    const owner = useRef(null);
    useLayoutEffect(() => {
      sources.set(owner, value);
      refresh();
    }, [value]);
    useLayoutEffect(() => () => {
      sources.delete(owner);
      refresh();
    }, []);
  }

  function useValue() {
    return useSyncExternalStore(subscribe, () => current, () => null);
  }

  return { usePublish, useValue };
}
