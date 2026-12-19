// POST-WEB-PRECACI-LOGIKA: a switched-off shortcut does not fire, and the list shows exactly what fires.
import { describe, expect, it } from "vitest";

import {
  ariaKeyshortcuts, DEFAULT_SHORTCUT_SETTINGS, isShortcutPreset, shellShortcut, shellShortcutGroups, shellShortcutKeys,
  SHORTCUT_PRESETS, type ShellKeyEvent, type ShellShortcutId, type ShellShortcutSettings,
} from "./shell-shortcuts";

const IDS: readonly ShellShortcutId[] = ["palette", "shortcutList"];
const key = (partial: Partial<ShellKeyEvent> & { key: string }): ShellKeyEvent => ({
  code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, isComposing: false, defaultPrevented: false, repeat: false, target: null, ...partial,
});
const settings = (patch: Partial<ShellShortcutSettings>): ShellShortcutSettings => ({ ...DEFAULT_SHORTCUT_SETTINGS, ...patch });

describe("standard layout", () => {
  it("fires the palette on Ctrl/Cmd+K and the list on Ctrl/Cmd+/ and on ?", () => {
    expect(shellShortcut(key({ key: "k", ctrlKey: true }), DEFAULT_SHORTCUT_SETTINGS)).toBe("palette");
    expect(shellShortcut(key({ key: "K", metaKey: true }), DEFAULT_SHORTCUT_SETTINGS)).toBe("palette");
    expect(shellShortcut(key({ key: "/", ctrlKey: true }), DEFAULT_SHORTCUT_SETTINGS)).toBe("shortcutList");
    expect(shellShortcut(key({ key: "?", shiftKey: true }), DEFAULT_SHORTCUT_SETTINGS)).toBe("shortcutList");
  });
  it("leaves ? to the text in a field, and ignores repeats, composition and handled events", () => {
    expect(shellShortcut(key({ key: "?", target: { tagName: "TEXTAREA" } as unknown as EventTarget }), DEFAULT_SHORTCUT_SETTINGS)).toBeNull();
    expect(shellShortcut(key({ key: "?", target: { tagName: "DIV", isContentEditable: true } as unknown as EventTarget }), DEFAULT_SHORTCUT_SETTINGS)).toBeNull();
    for (const flag of ["repeat", "isComposing", "defaultPrevented"] as const) {
      expect(shellShortcut(key({ key: "k", ctrlKey: true, [flag]: true }), DEFAULT_SHORTCUT_SETTINGS)).toBeNull();
    }
  });
});

describe("a switched-off shortcut does not fire", () => {
  it("shortcuts.enabled=false silences every shortcut, chords and single keys alike", () => {
    const off = settings({ enabled: false });
    expect(shellShortcut(key({ key: "k", ctrlKey: true }), off)).toBeNull();
    expect(shellShortcut(key({ key: "/", ctrlKey: true }), off)).toBeNull();
    expect(shellShortcut(key({ key: "?" }), off)).toBeNull();
    expect(shellShortcut(key({ key: "p", code: "KeyP", altKey: true }), settings({ enabled: false, preset: "zamjenski" }))).toBeNull();
  });
  it("shortcuts.single_key=false silences ? and keeps the chords", () => {
    const noSingle = settings({ singleKey: false });
    expect(shellShortcut(key({ key: "?" }), noSingle)).toBeNull();
    expect(shellShortcut(key({ key: "/", ctrlKey: true }), noSingle)).toBe("shortcutList");
    expect(shellShortcut(key({ key: "k", metaKey: true }), noSingle)).toBe("palette");
  });
});

describe("alternative layout", () => {
  const swap = settings({ preset: "zamjenski" });
  it("answers Alt+P and Alt+H by physical key and no longer the standard keys", () => {
    expect(shellShortcut(key({ key: "π", code: "KeyP", altKey: true }), swap)).toBe("palette");
    expect(shellShortcut(key({ key: "h", code: "KeyH", altKey: true }), swap)).toBe("shortcutList");
    expect(shellShortcut(key({ key: "k", ctrlKey: true }), swap)).toBeNull();
    expect(shellShortcut(key({ key: "?" }), swap)).toBeNull();
    expect(shellShortcut(key({ key: "/", ctrlKey: true }), swap)).toBeNull();
  });
  it("does not take AltGr (Ctrl+Alt) or other modifiers", () => {
    expect(shellShortcut(key({ key: "p", code: "KeyP", altKey: true, ctrlKey: true }), swap)).toBeNull();
    expect(shellShortcut(key({ key: "p", code: "KeyP", altKey: true, shiftKey: true }), swap)).toBeNull();
  });
  it("knows its presets and falls back to standard for others", () => {
    expect(SHORTCUT_PRESETS.every(isShortcutPreset)).toBe(true);
    expect(isShortcutPreset("nepoznat")).toBe(false);
  });
});

// Parity: press every key with every modifier under every setting. What fires must be on the list with the same keys,
// and every row of the list must fire (the list shows the real state).
const KEYS = [...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)), "Escape", "Enter", "Tab", "F1", "F10"];
const CODE = (k: string) => (/^[a-z]$/iu.test(k) ? `Key${k.toUpperCase()}` : "");
const ALL: ShellShortcutSettings[] = [true, false].flatMap((enabled) => [true, false].flatMap((singleKey) => SHORTCUT_PRESETS.map((preset) => ({ enabled, singleKey, preset }))));

describe("the list matches the definitions", () => {
  for (const isMac of [false, true]) {
    for (const s of ALL) {
      it(`${JSON.stringify(s)} ${isMac ? "Mac" : "PC"}`, () => {
        const rows = new Map(shellShortcutGroups(s, isMac).flatMap((g) => g.items).map((item) => [item.id, item.keys.split(" ili ")] as const));
        const fired = new Map<string, Set<string>>();
        for (const k of KEYS) {
          for (let bits = 0; bits < 16; bits++) {
            const ctrlKey = !isMac && (bits & 1) > 0, metaKey = isMac && (bits & 1) > 0, altKey = (bits & 4) > 0, shiftKey = (bits & 8) > 0;
            const id = shellShortcut(key({ key: k, code: CODE(k), ctrlKey, metaKey, altKey, shiftKey }), s);
            if (id === null) continue;
            const text = [ctrlKey && "Ctrl", metaKey && "Cmd", altKey && "Alt", k.length === 1 ? k.toUpperCase() : k].filter(Boolean).join("+");
            (fired.get(id) ?? fired.set(id, new Set()).get(id)!).add(text);
          }
        }
        // Every pressed chord is written on its row, and every written chord is pressed.
        for (const id of fired.keys()) expect(rows.has(id as ShellShortcutId), `${id} fires but is not listed`).toBe(true);
        for (const [id, written] of rows) expect([...fired.get(id) ?? []].sort(), id).toEqual([...written].sort());
      });
    }
  }
  it("is empty when shortcuts are off, and says nothing is promised to assistive technology", () => {
    expect(shellShortcutGroups(settings({ enabled: false }), false)).toEqual([]);
    for (const id of IDS) {
      expect(shellShortcutKeys(id, settings({ enabled: false }), false)).toBeNull();
      expect(ariaKeyshortcuts(id, settings({ enabled: false }))).toBeUndefined();
    }
  });
  it("writes Cmd on a Mac and gives aria-keyshortcuts for what fires", () => {
    expect(shellShortcutKeys("palette", DEFAULT_SHORTCUT_SETTINGS, true)).toBe("Cmd+K");
    expect(shellShortcutKeys("shortcutList", DEFAULT_SHORTCUT_SETTINGS, false)).toBe("Ctrl+/ ili ?");
    expect(shellShortcutKeys("shortcutList", settings({ singleKey: false }), false)).toBe("Ctrl+/");
    expect(ariaKeyshortcuts("palette", DEFAULT_SHORTCUT_SETTINGS)).toBe("Control+K Meta+K");
    expect(ariaKeyshortcuts("palette", settings({ preset: "zamjenski" }))).toBe("Alt+P");
  });
});
