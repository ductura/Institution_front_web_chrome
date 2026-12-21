import { describe, expect, it } from "vitest";

import { detectShortcutPlatform, shortcutGroupsForPlatform } from "./shortcut-platform";

describe("local shortcut presentation", () => {
  it.each([
    [{ platform: "Win32" }, "windows"],
    [{ platform: "Win32", maxTouchPoints: 5 }, "windows"],
    [{ platform: "Linux x86_64", userAgentData: { platform: "macOS", mobile: false } }, "macos"],
    [{ platform: "MacIntel" }, "macos"],
    [{ platform: "MacIntel", maxTouchPoints: 5 }, "apple-mobile"],
    [{ platform: "iPhone", userAgent: "iPhone" }, "apple-mobile"],
    [{ platform: "Win32", userAgent: "Windows Phone" }, "unknown"],
    [{ platform: "Win32", userAgentData: { mobile: true } }, "unknown"],
    [{ platform: "Linux x86_64" }, "unknown"],
    [{}, "unknown"],
  ] as const)("classifies device hints %j conservatively", (hints, expected) => {
    expect(detectShortcutPlatform(hints)).toBe(expected);
  });

  it("formats known and unknown platforms without changing the shortcut definitions", () => {
    const groups = (mac: boolean) => [{ id: "shell", title: "Alati", items: [
      { id: "list", label: "Prečaci", keys: mac ? "Cmd+/ ili ?" : "Ctrl+/ ili ?" },
      { id: "redo", label: "Ponovi", keys: mac ? "Cmd+Shift+Z" : "Ctrl+Y" },
      { id: "focus", label: "Fokus", keys: mac ? "Cmd+." : "Ctrl+. ili Alt+F" },
    ] }];
    const keys = (platform: Parameters<typeof shortcutGroupsForPlatform>[0]) =>
      shortcutGroupsForPlatform(platform, groups).flatMap((group) => group.items.map((row) => row.keys));
    expect(keys("windows")).toEqual(["Ctrl+/ ili ?", "Ctrl+Y", "Ctrl+. ili Alt+F"]);
    expect(keys("macos")).toEqual(["⌘+/ ili ?", "⌘+Shift+Z", "⌘+."]);
    expect(keys("unknown")).toEqual(["Ctrl/⌘+/ ili ?", "Ctrl+Y ili ⌘+Shift+Z", "Ctrl/⌘+. ili Alt+F"]);
    expect(keys("apple-mobile")).toEqual(keys("unknown"));
  });
});
