import type { ShortcutListGroup } from "@ductura/ui";

export type ShortcutPlatform = "windows" | "macos" | "apple-mobile" | "unknown";

type PlatformSignals = {
  platform?: string;
  userAgent?: string;
  maxTouchPoints?: number;
  userAgentData?: { platform?: string; mobile?: boolean };
};

/** Presentation only: never use this to decide whether a keypress executes. */
export function detectShortcutPlatform(browser: PlatformSignals): ShortcutPlatform {
  const agent = browser.userAgent ?? "";
  const platform = browser.userAgentData?.platform || browser.platform || "";
  if (/iPhone|iPad|iPod/iu.test(agent) || (/^Mac/iu.test(platform) && (browser.maxTouchPoints ?? 0) > 1)) {
    return "apple-mobile";
  }
  if (browser.userAgentData?.mobile || /Android|Windows Phone/iu.test(agent)) return "unknown";
  if (/^Win/iu.test(platform)) return "windows";
  if (/^Mac/iu.test(platform)) return "macos";
  return "unknown";
}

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
