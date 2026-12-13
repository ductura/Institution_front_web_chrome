/** The reader saved a note: the notebook of sources reads its list again (both live in the left panel). */
export const NOTES_CHANGED_EVENT = "ductura:source-notes-changed";

export function announceNotesChanged(): void {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(NOTES_CHANGED_EVENT));
}

export function onNotesChanged(handler: () => void): () => void {
  window.addEventListener(NOTES_CHANGED_EVENT, handler);
  return () => window.removeEventListener(NOTES_CHANGED_EVENT, handler);
}
