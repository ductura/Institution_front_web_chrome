"use client";

import { useEffect, useSyncExternalStore } from "react";

import type { SaveLevel } from "../save-level";

/**
 * ED-OGL-6 §12: the level the status bar shows, mirrored for the top bar's "Spremanje" dialog. Display only: the status bar
 * publishes the level it already derived (`saveLevelOf`, with the signed receipt rule); nothing here saves, records or decides.
 * `blocked`: another tab holds the document. While nothing is published the top bar offers no dialog.
 */
export type SaveStateShown = { readonly level: SaveLevel | null; readonly blocked: boolean };

let current: SaveStateShown | null = null;
const listeners = new Set<() => void>();

function set(shown: SaveStateShown | null) {
  if (current?.level === shown?.level && current?.blocked === shown?.blocked) return;
  current = shown;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Rendered by the live status bar: publishes its level while it is shown. */
export function SaveStateMirror({ level, blocked }: SaveStateShown) {
  useEffect(() => { set({ level, blocked }); }, [level, blocked]);
  useEffect(() => () => set(null), []);
  return null;
}

/** The level the status bar shows now, or null when there is no live status bar. */
export function useSaveStateShown(): SaveStateShown | null {
  return useSyncExternalStore(subscribe, () => current, () => null);
}

/** ED-OGL-6 §12: "Spremanje" leads to the conflict dialog when one is on the page; false when none took the request. */
export const CONFLICT_DIALOG_EVENT = "ductura:conflict-dialog";

export function requestConflictDialog(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new Event(CONFLICT_DIALOG_EVENT, { cancelable: true }));
}
