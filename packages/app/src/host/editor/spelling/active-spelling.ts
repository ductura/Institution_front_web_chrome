/**
 * ED-PRAVOPIS: the spelling check of the work open on this page, shared by the host that draws it
 * in the text (SpellingHost) and the toolbar's "Prikaz ▾ → Pisanje" items. One work is open at a
 * time, so one controller; the version changes on every switch, load or dictionary change, so the
 * menu reads a fresh state through `useSyncExternalStore`.
 */
import type { SpellingController } from "@/components/editor/spelling";

let active: SpellingController | null = null;
let offActive: (() => void) | null = null;
let version = 0;
const listeners = new Set<() => void>();

function bump(): void {
  version += 1;
  for (const fn of [...listeners]) fn();
}

/** Puts the page's controller in place; `null` only clears it while it is still the one set. */
export function setActiveSpelling(next: SpellingController | null, leaving?: SpellingController): void {
  if (next === null && leaving && active !== leaving) return;
  offActive?.();
  active = next;
  offActive = next ? next.subscribe(bump) : null;
  bump();
}

export const activeSpelling = (): SpellingController | null => active;
export const spellingVersion = (): number => version;

export function subscribeSpelling(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
