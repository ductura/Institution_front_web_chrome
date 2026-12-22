// POST-WEB-PRECACI-EDITOR (Daniel 12. 12. 2026.): the editor's shortcuts obey the same personal keys as the shell's
// (shortcuts.enabled, shortcuts.single_key, shortcuts.preset). Key listeners are not React, so they read the store's
// current values on every press; a saved change counts at once. React views use useShortcutSettings.
import { personalStore, type PersonalStore } from "../../../../packages/app/src/host/settings/personal/store";
import { DEFAULT_SHORTCUT_SETTINGS, isShortcutPreset, SHORTCUT_KEYS, type ShellShortcutSettings } from "../../../../packages/app/src/host/shell/shortcuts/shell-shortcuts";

export function currentShortcutSettings(store: PersonalStore = personalStore()): ShellShortcutSettings {
  const { values } = store.snapshot();
  const enabled = values.get(SHORTCUT_KEYS.enabled)?.value;
  const singleKey = values.get(SHORTCUT_KEYS.singleKey)?.value;
  const preset = values.get(SHORTCUT_KEYS.preset)?.value;
  return {
    enabled: typeof enabled === "boolean" ? enabled : DEFAULT_SHORTCUT_SETTINGS.enabled,
    singleKey: typeof singleKey === "boolean" ? singleKey : DEFAULT_SHORTCUT_SETTINGS.singleKey,
    preset: isShortcutPreset(preset) ? preset : DEFAULT_SHORTCUT_SETTINGS.preset,
  };
}

/** False when the person switched shortcuts off: a key that opens or switches a part of the app then does nothing. */
export const editorShortcutsOn = (): boolean => currentShortcutSettings().enabled;
