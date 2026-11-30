// ED-PROTO-JEDNAKO (L3): "Samo naslovi" is the prototype's ≡ in the rail head (rail.js `headBar`,
// features.js `outlineOnly`). The rail draws the button and the shell hides the text and shows the
// banner, so the one switch is shared here. It lives for the page only, as before (no storage).

type Listener = (on: boolean) => void;

let current = false;
const listeners = new Set<Listener>();

export function outlineOnly(): boolean {
  return current;
}

export function setOutlineOnly(on: boolean): void {
  if (on === current) return;
  current = on;
  listeners.forEach((listener) => listener(on));
}

/** Calls `listener` on each change; returns the function that stops listening. */
export function watchOutlineOnly(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
