// PIL-D8-PRECACI (P-D8): which key opens the editor's shortcut list from the host.
// "?" outside a text field only: "?" typed in the text, an input or a textarea is text.
// Ctrl/Cmd+/ stays with the editor commands (src/components/editor/commands), which already
// toggle their own list on it; answering it here as well would open two dialogs.
// "?" is a key of one character, so it answers only while shortcuts and single keys are on and the layout is the
// standard one (POST-WEB-PRECACI-EDITOR, the shell's definition).
import { opensShortcutList } from "@ductura/ui";

import { currentShortcutSettings } from "../../../../../../src/components/editor/commands/shortcut-settings";
import { shellShortcut, type ShellKeyEvent, type ShellShortcutSettings } from "../../shell/shortcuts/shell-shortcuts";

export type ListKeyEvent = Parameters<typeof opensShortcutList>[0];

export function opensEditorShortcutList(event: ListKeyEvent, settings: ShellShortcutSettings = currentShortcutSettings()): boolean {
  if (event.ctrlKey || event.metaKey || event.altKey) return false;
  return opensShortcutList(event) && shellShortcut(event as ShellKeyEvent, settings) === "shortcutList";
}
