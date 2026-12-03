/**
 * Daniel 3. 12.: the side bar's pins are kept in this browser until the server keeps them (SRV-ME-PINS).
 * They leave the browser with the person: every sign-out (shell, editor, every session) and an ended
 * session clear them, so a shared computer shows the next person nothing of the last one.
 */

export const PINS_PREFIX = "ductura.pins.v1.";

type ListStore = Pick<Storage, "key" | "length" | "removeItem">;

export function browserPinsStore(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/** Removes every pin this browser keeps, of every person. */
export function forgetPins(store: ListStore | null = browserPinsStore()): void {
  try {
    if (store === null) return;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key?.startsWith(PINS_PREFIX)) keys.push(key);
    }
    for (const key of keys) store.removeItem(key);
  } catch {
    // Nothing more to do.
  }
}
