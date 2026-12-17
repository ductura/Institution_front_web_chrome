// STUD-2 (package `.goal` "Današnji cilj"): while a writing session with a word goal runs, the rail's meter shows the
// words written in it against the goal. The footer owns the session; it publishes only these two numbers here, and
// the rail reads them. Nothing leaves the browser.
import { useSyncExternalStore } from "react";

export type SessionGoal = { readonly written: number; readonly goal: number };

let current: SessionGoal | null = null;
const listeners = new Set<() => void>();

/** Sets the running session's progress, or `null` when no session with a word goal runs. */
export function publishSessionGoal(next: SessionGoal | null): void {
  const value = next && next.goal > 0 ? { written: Math.max(0, next.written), goal: next.goal } : null;
  if (value?.written === current?.written && value?.goal === current?.goal) return;
  current = value;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
const read = () => current;

/** The running session's words against its goal, or `null`. */
export function useSessionGoal(): SessionGoal | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
