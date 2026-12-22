/**
 * Focus mode of the editor (WEB-1605 part 3, WEB-6B): the work alone, with
 * the rails, the panels and the command row hidden (SidePanels.module.css,
 * `data-focus`). Ctrl+. (Cmd+. on a Mac) turns it on and off, Esc turns it
 * off, and the palette, Alt+F and the toolbar button switch it (ED-OGL-15, toggleFocusMode,
 * sample app.js:23); in the work layout the tool row stays. Panels closed before
 * stay closed after, because focus mode only hides them and keeps their state.
 */

import { createContext } from "react";
import { editorShortcutsOn } from "../commands/shortcut-settings";

import { escFree } from "../esc-layers";

/** The event the palette sends, since it lives outside the panel layout. */
export const FOCUS_MODE_EVENT = "ductura:focus-mode";

type Key = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "isComposing" | "repeat">;

/**
 * Whether a key turns focus mode on or off. A key someone else took, an IME
 * composition, a held key and any key while a modal dialog is open stay with
 * their owner, so Esc closes the dialog first and focus mode only after.
 */
export function togglesFocus(event: Key, focus: boolean, modalOpen: boolean): boolean {
  if (event.isComposing || event.repeat || modalOpen) return false;
  // ProseMirror prevents every Esc in the sheet, so an Esc asks whether anybody used it (ED-OGL-23).
  if (event.key === "Escape") return focus && escFree(event);
  if (event.defaultPrevented) return false;
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key === "." && editorShortcutsOn();
}

/** Asks the panel layout of this page to turn focus mode on, or to set it to `on`. */
export function requestFocusMode(target: EventTarget = document, on = true): void {
  target.dispatchEvent(new CustomEvent<{ on: boolean | "toggle" }>(FOCUS_MODE_EVENT, { detail: { on } }));
}

/**
 * ED-OGL-15: switches focus mode, as the sample's `run('focus')` does for its toolbar button, the palette and
 * Alt+F (app.js:23).
 */
export function toggleFocusMode(target: EventTarget = document): void {
  target.dispatchEvent(new CustomEvent<{ on: boolean | "toggle" }>(FOCUS_MODE_EVENT, { detail: { on: "toggle" } }));
}

/** What a request asks for, given the current state; a request without a state turns focus mode on. */
export function requestedFocus(event: Event, focus: boolean): boolean {
  const on = (event as CustomEvent<{ on?: boolean | "toggle" } | null>).detail?.on;
  return on === "toggle" ? !focus : on ?? true;
}

/**
 * Whether focus mode is on, for the toolbar's own button: in the work layout the tool row stays in focus mode
 * (sample editor.css:69 hides only #head, #left, #right), so its button turns into "Izađi iz fokusa".
 */
export const FocusModeState = createContext(false);
