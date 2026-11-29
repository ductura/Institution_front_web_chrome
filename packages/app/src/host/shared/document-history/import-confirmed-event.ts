// A confirmed import adds a row to the work's import history. The import dialog and the history list
// are separate components, so the dialog announces it here and the list reads again.
export const IMPORT_CONFIRMED_EVENT = "ductura:import-confirmed";

/** Announces that the server accepted an import of this work. */
export function announceImportConfirmed(workId: string, target: EventTarget = document): void {
  target.dispatchEvent(new CustomEvent(IMPORT_CONFIRMED_EVENT, { detail: { workId } }));
}

/** Calls back when an import of this work is confirmed; returns the function that stops listening. */
export function onImportConfirmed(workId: string, callback: () => void, target: EventTarget = document): () => void {
  const listener = (event: Event) => { if ((event as CustomEvent<{ workId?: string }>).detail?.workId === workId) callback(); };
  target.addEventListener(IMPORT_CONFIRMED_EVENT, listener);
  return () => target.removeEventListener(IMPORT_CONFIRMED_EVENT, listener);
}
