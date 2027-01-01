// IDE-T1: whether the student's work is in the reading view. The switch lives in EditorPageWork; hosts mounted
// beside the editor (the comment cards under their paragraphs) read it here.
import { useSyncExternalStore } from "react";

let on = false;
const listeners = new Set<() => void>();

export function setReadingView(next: boolean): void {
  if (on === next) return;
  on = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export const useReadingView = () => useSyncExternalStore(subscribe, () => on, () => false);
