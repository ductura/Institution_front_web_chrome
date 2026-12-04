// A proof saved for a source, told to whoever shows which sources have proofs (the marks in the text), so they
// do not wait for the work to be opened again (Codex review of WEB#1424 at 1724e833).
const EVENT = "ductura:proof-saved";

export function announceProofSaved(sourceId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(EVENT, { detail: sourceId }));
}

/** Calls `saved` with the source's id for every proof saved from now on; returns the unsubscribe. */
export function onProofSaved(saved: (sourceId: string) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const listener = (event: Event) => {
    const id = (event as CustomEvent<unknown>).detail;
    if (typeof id === "string") saved(id);
  };
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

// A proof removed (review thread on WEB#1482): the source may have no proof left, so its marks are asked again.
const REMOVED = "ductura:proof-removed";

export function announceProofRemoved(sourceId: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(REMOVED, { detail: sourceId }));
}

/** Calls `removed` with the source's id for every proof removed from now on; returns the unsubscribe. */
export function onProofRemoved(removed: (sourceId: string) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const listener = (event: Event) => {
    const id = (event as CustomEvent<unknown>).detail;
    if (typeof id === "string") removed(id);
  };
  window.addEventListener(REMOVED, listener);
  return () => window.removeEventListener(REMOVED, listener);
}