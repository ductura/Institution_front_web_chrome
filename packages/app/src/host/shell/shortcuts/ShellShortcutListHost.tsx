"use client";

// POST-WEB-PRECACI-IZGLED: the shell's shortcut list in a window. It opens by the person's "Ovaj popis" shortcut
// (Ctrl/Cmd+/ or "?" in the standard layout, Alt+H in the alternative one) and lists only the shortcuts that fire now.
// It is mounted with the shell only, so the editor's own list (EditorShortcutListHost, a frame without the shell) never
// meets it. While another window is open (the palette), the key leaves it alone, so two windows never stack.
import { useCallback, useState } from "react";
import { ShortcutListDialog,type ShortcutListGroup } from "@ductura/ui";

import type { PersonalStore } from "../../settings/personal/store";
import { shortcutGroupsForPlatform } from "../../shared/platform/shortcut-platform";
import { useShortcutPlatform } from "../../shared/platform/use-shortcut-platform";
import { shellShortcutsHr } from "./messages.hr";
import { shellShortcutGroups } from "./shell-shortcuts";
import { useShellShortcut, useShortcutSettings } from "./use-shortcut-settings";

// Only a modal window counts (the shared Dialog is a native <dialog>); the guide's bubble and the notification panel
// carry role="dialog" without blocking the page, so they do not.
const otherWindowOpen = (): boolean => document.querySelector("dialog[open]") !== null;

export function ShellShortcutListHost({ store }: { store?: PersonalStore }) {
  const [personal,setPersonal]=useState<ShortcutListGroup[]>([]);
  const [open, setOpen] = useState(false);
  const { settings } = useShortcutSettings(store);
  const platform = useShortcutPlatform();
  const toggle = useCallback(() => {
    const groups:ShortcutListGroup[]=[];
    window.dispatchEvent(new CustomEvent("ductura:list-shortcuts",{detail:groups}));
    setPersonal(groups);
    setOpen((now) => (now ? false : !otherWindowOpen()));
  }, []);
  useShellShortcut("shortcutList", toggle, store);
  return (
    <ShortcutListDialog
      open={open}
      groups={shortcutGroupsForPlatform(platform, (mac) => [...shellShortcutGroups(settings, mac),...(settings.enabled?personal:[])])}
      emptyText={shellShortcutsHr.allOff}
      onClose={() => setOpen(false)}
    />
  );
}
