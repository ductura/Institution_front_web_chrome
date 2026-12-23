"use client";

import { useEffect, useSyncExternalStore } from "react";

import { useLocale } from "../../../i18n";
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
 * The shell's own switch (ThemeSwitch in @ductura/ui) has no "disabled" option, so the host closes its buttons, also
 * those mounted later (the account menu, the drawer). The hint on the row then says why. Returns the way back.
 */
function closeShellSwitches(why: string): () => void {
  const closed = new Map<HTMLElement, string | null>();
  const close = () => {
    for (const row of closed.keys()) if (!row.isConnected) closed.delete(row);
    for (const row of document.querySelectorAll<HTMLElement>("[data-theme-switch]")) {
      if (!closed.has(row)) {
        closed.set(row, row.getAttribute("title"));
        row.setAttribute("title", why);
      }
      for (const button of row.querySelectorAll("button")) button.disabled = true;
    }
  };
  close();
  const watch = new MutationObserver(close);
  watch.observe(document.body, { childList: true, subtree: true });
  return () => {
    watch.disconnect();
    for (const [row, title] of closed) {
      if (title === null) row.removeAttribute("title");
      else row.setAttribute("title", title);
      for (const button of row.querySelectorAll("button")) button.disabled = false;
    }
  };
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
  const why = useLocale().app.profile.display.theme.locked;
  useEffect(() => {
    setLocked(theme);
    return () => setLocked(null);
  }, [theme]);
  const isLocked = theme !== null;
  useEffect(() => (isLocked ? closeShellSwitches(why) : undefined), [isLocked, why]);
  return null;
}
