// Prototype toolbar2.js 124 `t2Gut` ("Rub lista s oznakama"): the margin gutter of marks and page estimates can be
// turned off. On unless the person chose otherwise; kept in this browser as the page estimate is.
const KEY = "ductura:editor:gutter";
const EVENT = "ductura:gutter";

export function readGutter(): boolean {
  try { return window.localStorage.getItem(KEY) !== "0"; } catch { return true; }
}

export function keepGutter(on: boolean): void {
  try { window.localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* the choice lasts this visit */ }
  window.dispatchEvent(new CustomEvent<boolean>(EVENT, { detail: on }));
}

/** Follows the choice made in the view menu; returns the function that stops following. */
export function watchGutter(on: (value: boolean) => void): () => void {
  const heard = (event: Event) => on((event as CustomEvent<boolean>).detail);
  window.addEventListener(EVENT, heard);
  return () => window.removeEventListener(EVENT, heard);
}
