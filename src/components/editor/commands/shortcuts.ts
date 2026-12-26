import { shellShortcut, type ShellShortcutSettings } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";
import { shortcutDialogGroups } from "./shortcut-definitions";
import { currentShortcutSettings } from "./shortcut-settings";

export const onMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function editorShortcut(event: KeyboardEvent, settings: ShellShortcutSettings = currentShortcutSettings()) {
  if (event.defaultPrevented || event.isComposing || event.repeat) return null;
  // ED-POB-128: back to the place before a jump. On a Mac Option+arrow moves by a word, so there it is Ctrl+- as in code editors.
  // The character is read, not the place of the key: "-" is elsewhere on a Croatian keyboard than on an American one.
  if (settings.enabled && onMac() && event.ctrlKey && !event.metaKey && !event.altKey && (event.key === "-" || event.key === "_")) {
    return event.shiftKey ? "jumpForward" : "jumpBack";
  }
  if (event.shiftKey) return null;
  const mod = event.ctrlKey || event.metaKey;
  // Alt+F10 is keyboard navigation (the way from the text to the toolbar), so no setting takes it away.
  if (!mod && event.altKey && event.key === "F10") return "toolbar";
  if (!settings.enabled) return null;
  // The palette and the list have the shell's one definition, with its layouts. "?" (no modifier) is the list host's.
  if (mod || event.altKey) {
    const shared = shellShortcut(event, settings);
    if (shared === "palette") return "palette";
    if (shared === "shortcutList") return "shortcuts";
  }
  // ED-OGL-3: the sample's Alt+M (comment) and Alt+F (focus), as additions to ours (Ctrl+Alt+M, Ctrl+.). Not on a Mac, where Option+M and Option+F type letters.
  if (!mod && event.altKey && !onMac()) {
    if (event.key.toLowerCase() === "m") return "comment";
    if (event.key.toLowerCase() === "f") return "focus";
    if (event.key === "ArrowLeft") return "jumpBack";
    if (event.key === "ArrowRight") return "jumpForward";
  }
  if (!mod || event.altKey) return null;
  if (event.key.toLowerCase() === "f") return "find";
  return null;
}

/** The editor's list: the one definition (shortcut-definitions.ts), Ctrl written for both platforms. */
export function shortcutGroups(editable: boolean, settings: ShellShortcutSettings = currentShortcutSettings()) {
  return shortcutDialogGroups(editable, false, true, settings);
}