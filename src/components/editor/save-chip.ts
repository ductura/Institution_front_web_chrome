"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * ED-DIZ (gornja traka): the status bar's save chip, mirrored for the top bar's dot beside the title. Display only: the
 * status bar publishes what it already shows, the top bar reads it; nothing here saves, records or decides a level.
 */
export type SaveChip = { readonly text: string; readonly dot: string };

let current: SaveChip | null = null;
const listeners = new Set<() => void>();

function set(chip: SaveChip | null) {
  if (current?.text === chip?.text && current?.dot === chip?.dot) return;
  current = chip;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Rendered inside the status bar's chip: publishes it while it is shown. */
export function SaveChipMirror({ text, dot }: SaveChip) {
  useEffect(() => { set({ text, dot }); }, [text, dot]);
  useEffect(() => () => set(null), []);
  return null;
}

/** The chip the status bar shows now, or null when there is no status bar. */
export function useSaveChip(): SaveChip | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}
