/**
 * ED-112: "Struktura rada" by keyboard and from the palette, as the prototype's
 * `ACT.railToggle` (features.js): Ctrl+\ (Cmd+\ on a Mac) shows or hides the
 * structure rail, and on a narrow screen opens or closes its drawer. The
 * palette lives outside the panel layout, so it asks with an event, as focus
 * mode does (focus-mode.ts).
 */

import { editorShortcutsOn } from "../commands/shortcut-settings";

/** The event the palette sends to the panel layout of this page. */
export const STRUCTURE_RAIL_EVENT = "ductura:structure-rail";

type Key = Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "defaultPrevented" | "isComposing" | "repeat">
  & Partial<Pick<KeyboardEvent, "getModifierState">>;

/**
 * Whether a key shows or hides the structure. A key someone else took, an IME
 * composition, a held key and any key while a modal dialog is open stay with
 * their owner. NAR-6: AltGr+Q types a backslash on Croatian Windows keyboards.
 * Leave Ctrl+Alt to typing and accept Ctrl or Cmd with the physical Ž key.
 */
export function togglesRail(event: Key, modalOpen: boolean): boolean {
  if (event.defaultPrevented || event.isComposing || event.repeat || modalOpen || !editorShortcutsOn()) return false;
  if (!(event.ctrlKey || event.metaKey) || event.shiftKey) return false;
  if (event.key === "Dead" || event.getModifierState?.("AltGraph")) return false;
  if (event.ctrlKey && event.altKey) return false;
  return event.key === "\\" || (!event.altKey && event.code === "Backslash");
}

/** Asks the panel layout of this page to show or hide the structure. */
export function requestStructureRail(target: EventTarget = document): void {
  target.dispatchEvent(new Event(STRUCTURE_RAIL_EVENT));
}
