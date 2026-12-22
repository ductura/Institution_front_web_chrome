import { resolvePlatform, signalsFrom, type NavigatorLike } from "@ductura/device-platform";
import type { ShortcutListGroup } from "@ductura/ui";

export type ShortcutPlatform = "windows" | "macos" | "apple-mobile" | "unknown";

/** Presentation only: never use this to decide whether a keypress executes. */
export function detectShortcutPlatform(browser: NavigatorLike): ShortcutPlatform {
  const hints = signalsFrom(browser);
  const os = resolvePlatform(hints);
  if (os === "ios") return "apple-mobile";
  if (hints.hints?.mobile || /Windows Phone/iu.test(hints.userAgent)) return "unknown";
  return os === "windows" || os === "macos" ? os : "unknown";
}

// The editor's existing Apple keyboard convention is retained for iPad/iPhone with a keyboard.
export const editorShortcutUsesMac = (platform: ShortcutPlatform): boolean =>
  platform === "macos" || platform === "apple-mobile";

const commandSymbol = (keys: string) => keys.replace(/\bCmd(?=\+)/gu, "⌘");
const controlSpelling = (keys: string) => keys.replace(/\bCmd(?=\+)/gu, "Ctrl");

function portableKeys(windows: string, mac: string): string {
  const apple = mac.split(" ili ");
  const control = windows.split(" ili ");
  const choices = new Set(control.map((key) => (
    apple.some((candidate) => candidate !== key && controlSpelling(candidate) === key)
      ? key.replace(/\bCtrl(?=\+)/gu, "Ctrl/⌘")
      : key
  )));
  for (const key of apple) {
    if (!control.includes(controlSpelling(key))) choices.add(commandSymbol(key));
  }
  return [...choices].join(" ili ");
}

/** Standalone editor hint. Keep both variants for Apple mobile external keyboards and unknown devices. */
export function editorShortcutLabel(platform: ShortcutPlatform, control: string, command: string): string {
  if (platform === "macos") return commandSymbol(command);
  return platform === "windows" ? control : portableKeys(control, command);
}

/** Format existing lists without changing the shortcut definitions or any listened-to key. */
export function shortcutGroupsForPlatform(
  platform: ShortcutPlatform,
  groups: (mac: boolean) => ShortcutListGroup[],
): ShortcutListGroup[] {
  if (platform === "windows") return groups(false);
  if (platform === "macos") return groups(true).map((group) => ({
    ...group, items: group.items.map((row) => ({ ...row, keys: commandSymbol(row.keys) })),
  }));
  const apple = new Map(groups(true).flatMap((group) => group.items.map((row) => [row.id, row.keys] as const)));
  return groups(false).map((group) => ({
    ...group,
    items: group.items.map((row) => ({ ...row, keys: portableKeys(row.keys, apple.get(row.id) ?? row.keys) })),
  }));
}
