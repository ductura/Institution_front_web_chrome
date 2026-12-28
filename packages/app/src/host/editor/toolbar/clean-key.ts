/**
 * ED-CIJELI: Ctrl+Alt+H (Cmd+Alt+H on a Mac) switches "Čisti tekst" on and off, as the prototype's `t2Clean`
 * does (text2.js; INVENTAR "Čisti tekst"). It works anywhere on the page, not only in the text, and for a student
 * who can write; it never takes a key a dialog or a text field of another part has already handled.
 */
import { editorShortcutsOn } from "@/components/editor/commands/shortcut-settings";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/u.test(navigator.platform ?? "");

type KeyLike = Pick<KeyboardEvent, "key" | "altKey" | "shiftKey" | "ctrlKey" | "metaKey">
  & Partial<Pick<KeyboardEvent, "code" | "defaultPrevented" | "isComposing" | "getModifierState">>;

/** True for the clean-text chord. Alt+H makes a different character on some layouts, so the physical key is read too. */
export function isCleanKey(event: KeyLike, mac = IS_MAC): boolean {
  if (event.defaultPrevented || event.isComposing) return false;
  const mod = mac ? event.metaKey : event.ctrlKey;
  if (!event.altKey || !mod || event.shiftKey) return false;
  // NAR-6: AltGr can report Ctrl+Alt, and a dead key precedes composition.
  if (event.key === "Dead" || event.getModifierState?.("AltGraph")) return false;
  return event.key.toLowerCase() === "h" || event.code === "KeyH";
}

/** Listens on the page for the chord; `toggle` runs once per press. Returns the way to stop. */
export function listenCleanKey(toggle: () => void, target: Pick<Document, "addEventListener" | "removeEventListener"> = document): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (!isCleanKey(event) || !editorShortcutsOn()) return;
    event.preventDefault();
    toggle();
  };
  target.addEventListener("keydown", onKey);
  return () => target.removeEventListener("keydown", onKey);
}

/** The event that asks the toolbar to switch "Čisti tekst" (the palette's command, the chord). */
export const CLEAN_TOGGLE_EVENT = "ductura:clean-text-toggle";

/** Asks the page to switch "Čisti tekst"; false when nothing listens (a work that cannot be written in). */
export function requestCleanToggle(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new Event(CLEAN_TOGGLE_EVENT, { cancelable: true }));
}
