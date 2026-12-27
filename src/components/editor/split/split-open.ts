// ED-POB-71: whether the second, read-only view of the same work is open. The tool row switches it, the panel layout
// makes room for it and the view itself closes it, so the one switch is shared here. For this page only, never stored.
import { useSyncExternalStore } from "react";

let open = false;
const listeners = new Set<() => void>();

export const splitIsOpen = (): boolean => open;
const closedOnServer = () => false;

export function setSplitOpen(next: boolean): void {
  if (next === open) return;
  open = next;
  splitRoomChanges();
}

/** Said also when the structure comes or goes beside the open view: the sheet then gets another width too. */
export function splitRoomChanges(): void {
  listeners.forEach((listener) => listener());
}

/** Called at the moment of the switch, before the page is drawn anew. */
export function onSplitChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useSplitOpen(): boolean {
  return useSyncExternalStore(onSplitChange, splitIsOpen, closedOnServer);
}
