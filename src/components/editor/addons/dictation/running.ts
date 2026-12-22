/** The dictation running on this page, for the notice above the text: how to stop it, or null while the microphone is off. */
let stop: (() => void) | null = null;
const listeners = new Set<() => void>();

export function setDictationRunning(next: (() => void) | null): void {
  if (stop === next) return;
  stop = next;
  listeners.forEach((listener) => listener());
}

export const dictationRunning = (): (() => void) | null => stop;

export function watchDictationRunning(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
