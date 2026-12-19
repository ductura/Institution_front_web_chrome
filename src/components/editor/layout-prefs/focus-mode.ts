/**
 * Focus mode of the editor (WEB-1605 part 3, WEB-6B): the work alone, with
 * the rails, the panels and the command row hidden (SidePanels.module.css,
 * `data-focus`). Ctrl+. (Cmd+. on a Mac) turns it on and off, Esc turns it
 * off, and the palette, Alt+F and the toolbar button switch it (ED-OGL-15,
 * sample app.js:23); in the work layout the tool row stays. Panels closed before
 * stay closed after, because focus mode only hides them and keeps their state.
 */

import { createContext } from "react";

/** The event the palette sends, since it lives outside the panel layout. */
export const FOCUS_MODE_EVENT = "ductura:focus-mode";

type Key = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "isComposing" | "repeat">;

/**
 * Whether a key turns focus mode on or off. A key someone else took, an IME
 * composition, a held key and any key while a modal dialog is open stay with
 * their owner, so Esc closes the dialog first and focus mode only after.
 */
export function togglesFocus(event: Key, focus: boolean, modalOpen: boolean): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat || modalOpen) return false;
  const shortcut = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key === ".";
  return shortcut || (focus && event.key === "Escape");
}

/**
 * Asks the panel layout of this page to switch focus mode (ED-OGL-15). Without `on` it toggles, as the sample's
 * `run('focus')` does for its toolbar button, the palette, Alt+F and the timer (app.js:23, 91); `on` sets it.
 */
export function requestFocusMode(target: EventTarget = document, on?: boolean): void {
  target.dispatchEvent(new CustomEvent<{ on?: boolean }>(FOCUS_MODE_EVENT, { detail: { on } }));
}

/** What a request asks for, given the current state. */
export function requestedFocus(event: Event, focus: boolean): boolean {
  const on = (event as CustomEvent<{ on?: boolean } | null>).detail?.on;
  return typeof on === "boolean" ? on : !focus;
}

/**
 * Whether focus mode is on, for the toolbar's own button: in the work layout the tool row stays in focus mode
 * (sample editor.css:69 hides only #head, #left, #right), so its button turns into "Izađi iz fokusa".
 */
export const FocusModeState = createContext(false);
