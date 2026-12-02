/**
 * ED-CIJELI (prototype text2.js "pravopis", spell.js): Prikaz > Pravopis and the palette item switch the spelling check,
 * and "Sljedeća pravopisna pogreška" jumps to the next marked word. The check lives with the open work
 * (SpellingHost), so a menu elsewhere on the page asks for it by an event, as Navod and Novi izvor do.
 */
export const SPELLING_TOGGLE_REQUEST = "ductura:spelling-toggle";
export const SPELLING_NEXT_REQUEST = "ductura:spelling-next";
/** The host announces its state here so a menu can show "uključen / isključen / nije dostupan" next to the item. */
export const SPELLING_STATE_CHANGED = "ductura:spelling-state";

/** False when no open work took the request (nothing to check yet). */
export function requestSpellingToggle(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent(SPELLING_TOGGLE_REQUEST, { cancelable: true }));
}
export function requestSpellingNext(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent(SPELLING_NEXT_REQUEST, { cancelable: true }));
}
