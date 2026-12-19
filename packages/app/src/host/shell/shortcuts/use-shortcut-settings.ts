"use client";

import { useEffect, useRef } from "react";

import { usePersonalSetting } from "../../settings/personal/use-personal-setting";
import type { PersonalProblem, PersonalStore } from "../../settings/personal/store";
import { DEFAULT_SHORTCUT_SETTINGS, isShortcutPreset, shellShortcut, SHORTCUT_KEYS, type ShellKeyEvent, type ShellShortcutId, type ShellShortcutSettings, type ShortcutPreset } from "./shell-shortcuts";

export type ShortcutSettingsView = {
  readonly settings: ShellShortcutSettings;
  /** Any of the three is on its way to the server; the old value stays until it answers. */
  readonly saving: boolean;
  /** The last save of a shortcut setting was not kept (the old value is back); null after a good save. */
  readonly problem: PersonalProblem | null;
  /** An institution locked the key: the person cannot change it. */
  readonly locked: { readonly enabled: boolean; readonly singleKey: boolean; readonly preset: boolean };
  readonly setEnabled: (value: boolean) => Promise<"saved" | PersonalProblem>;
  readonly setSingleKey: (value: boolean) => Promise<"saved" | PersonalProblem>;
  readonly setPreset: (value: ShortcutPreset) => Promise<"saved" | PersonalProblem>;
};

/**
 * The person's shortcut settings (shortcuts.enabled, shortcuts.single_key, shortcuts.preset) on the shared personal store.
 * The store notifies every subscriber at once, so a save changes the shell's shortcuts at once, without a reload.
 */
export function useShortcutSettings(store?: PersonalStore): ShortcutSettingsView {
  const enabled = usePersonalSetting(SHORTCUT_KEYS.enabled, DEFAULT_SHORTCUT_SETTINGS.enabled, store);
  const singleKey = usePersonalSetting(SHORTCUT_KEYS.singleKey, DEFAULT_SHORTCUT_SETTINGS.singleKey, store);
  const preset = usePersonalSetting(SHORTCUT_KEYS.preset, DEFAULT_SHORTCUT_SETTINGS.preset as string, store);
  const { save: saveEnabled } = enabled;
  const { save: saveSingleKey } = singleKey;
  const { save: savePreset } = preset;
  return {
    // A value the code does not know (a newer server) is the default layout, never a silent switch-off.
    settings: { enabled: enabled.value, singleKey: singleKey.value, preset: isShortcutPreset(preset.value) ? preset.value : DEFAULT_SHORTCUT_SETTINGS.preset },
    saving: enabled.saving || singleKey.saving || preset.saving,
    problem: enabled.problem ?? singleKey.problem ?? preset.problem,
    locked: { enabled: enabled.locked, singleKey: singleKey.locked, preset: preset.locked },
    setEnabled: saveEnabled,
    setSingleKey: saveSingleKey,
    setPreset: savePreset,
  };
}

/**
 * Runs `handler` when the person presses the shell shortcut `id` under their current settings. The listener reads the
 * newest settings on every key, so a switched-off shortcut does not fire and a saved change counts at once.
 */
export function useShellShortcut(id: ShellShortcutId, handler: () => void, store?: PersonalStore): void {
  const { settings } = useShortcutSettings(store);
  const latest = useRef({ settings, handler });
  latest.current = { settings, handler };
  useEffect(() => {
    const on = (event: KeyboardEvent) => {
      if (shellShortcut(event as ShellKeyEvent, latest.current.settings) !== id) return;
      event.preventDefault();
      latest.current.handler();
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [id]);
}
