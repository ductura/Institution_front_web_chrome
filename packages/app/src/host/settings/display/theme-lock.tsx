"use client";

import { useEffect, useSyncExternalStore } from "react";

import { usePersonalSetting } from "../personal/use-personal-setting";

export type LockedTheme = "system" | "dark" | "light";

const THEMES: readonly string[] = ["system", "dark", "light"] satisfies readonly LockedTheme[];
const listeners = new Set<() => void>();
let locked: LockedTheme | null = null;

function setLocked(next: LockedTheme | null) {
  if (next === locked) return;
  locked = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** The theme the person's institution locked, or null when the person chooses it. */
export function useLockedTheme(): LockedTheme | null {
  return useSyncExternalStore(subscribe, () => locked, () => null);
}

/**
 * ARH-E5: AppearanceProvider is the one place that sets the theme, but it also stands on the signed-out pages.
 * This component stands only in the signed-in host: it tells the provider about the institution's lock and takes
 * the lock away when the person leaves. A value without a lock is not used, because the server then answers with
 * its own default, not with this person's choice.
 */
export function ThemeLock() {
  const setting = usePersonalSetting("display.theme", "system");
  const theme = setting.locked && THEMES.includes(setting.value) ? setting.value as LockedTheme : null;
  useEffect(() => {
    setLocked(theme);
    return () => setLocked(null);
  }, [theme]);
  return null;
}
