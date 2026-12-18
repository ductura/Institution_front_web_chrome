import { shortcutDialogGroups } from "./shortcut-definitions";

const onMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export function editorShortcut(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.shiftKey) return null;
  const mod = event.ctrlKey || event.metaKey;
  if (!mod && event.altKey && event.key === "F10") return "toolbar";
  // ED-OGL-3: the sample's Alt+M (comment) and Alt+F (focus), as additions to ours (Ctrl+Alt+M, Ctrl+.). Not on a Mac, where Option+M and Option+F type letters.
  if (!mod && event.altKey && !onMac()) {
    if (event.key.toLowerCase() === "m") return "comment";
    if (event.key.toLowerCase() === "f") return "focus";
  }
  if (!mod || event.altKey) return null;
  if (event.key.toLowerCase() === "k") return "palette";
  if (event.key === "/") return "shortcuts";
  if (event.key.toLowerCase() === "f") return "find";
  return null;
}

/** The editor's list: the one definition (shortcut-definitions.ts), Ctrl written for both platforms. */
export function shortcutGroups(editable: boolean) {
  return shortcutDialogGroups(editable);
}