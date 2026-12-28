// ED-PANEL-PREKIDAC: the kept choice of the wide-window sides and the side panel's key.
import { describe, expect, it } from "vitest";

import { DEFAULT_VISIBILITY, readVisibility, sideChoices, togglesPanel, VISIBILITY_KEY, writeVisibility } from "./side-visibility";

const memory = () => {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
};

describe("readVisibility / writeVisibility", () => {
  it("distinguishes a rail-only preference from an explicit panel choice", () => {
    const storage = memory();
    expect(sideChoices(storage)).toEqual({});
    writeVisibility({ rail: false }, storage);
    expect(sideChoices(storage)).toEqual({ rail: false });
    expect(readVisibility(storage)).toEqual({ rail: false, panel: true });
    for (const panel of [true, false]) {
      writeVisibility({ rail: false, panel }, storage);
      expect(sideChoices(storage).panel).toBe(panel);
    }
    storage.setItem(VISIBILITY_KEY, JSON.stringify({ panel: "false" }));
    expect(sideChoices(storage).panel).toBeUndefined();
  });

  it("shows both sides when nothing is kept, and keeps what was chosen", () => {
    const storage = memory();
    expect(readVisibility(storage)).toEqual(DEFAULT_VISIBILITY);
    expect(writeVisibility({ rail: false, panel: true }, storage)).toBe(true);
    expect(readVisibility(storage)).toEqual({ rail: false, panel: true });
  });

  it("shows a side whose kept value is broken or missing, and never throws", () => {
    const storage = memory();
    storage.setItem(VISIBILITY_KEY, "{not json");
    expect(readVisibility(storage)).toEqual(DEFAULT_VISIBILITY);
    storage.setItem(VISIBILITY_KEY, JSON.stringify({ rail: "no" }));
    expect(readVisibility(storage)).toEqual(DEFAULT_VISIBILITY);
    const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readVisibility(blocked)).toEqual(DEFAULT_VISIBILITY);
    expect(writeVisibility({ rail: true, panel: false }, blocked)).toBe(false);
    expect(readVisibility(undefined)).toEqual(DEFAULT_VISIBILITY);
  });

  it("does not throw when the browser blocks reaching localStorage itself", () => {
    const own = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true, get: () => { throw new DOMException("The operation is insecure.", "SecurityError"); },
    });
    try {
      expect(readVisibility()).toEqual(DEFAULT_VISIBILITY);
      expect(writeVisibility({ rail: false, panel: false })).toBe(false);
    } finally {
      if (own) Object.defineProperty(globalThis, "localStorage", own);
      else delete (globalThis as { localStorage?: Storage }).localStorage;
    }
  });
});

describe("togglesPanel", () => {
  const key = (init: Partial<KeyboardEvent>) => ({
    key: "", code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, isComposing: false, repeat: false, ...init,
  });

  it("leaves dead keys and AltGraph to typing even on the physical Backslash key", () => {
    const chord = { code: "Backslash", ctrlKey: true, shiftKey: true };
    expect(togglesPanel(key({ ...chord, key: "Dead" }), false)).toBe(false);
    expect(togglesPanel(key({ ...chord, key: "|", getModifierState: (name) => name === "AltGraph" }), false)).toBe(false);
    expect(togglesPanel(key({ ...chord, key: "Ž", getModifierState: () => false }), false)).toBe(true);
  });

  it("answers Ctrl+Shift+\\ and Cmd+Shift+\\, by key or by the key's place", () => {
    expect(togglesPanel(key({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true }), false)).toBe(true);
    expect(togglesPanel(key({ key: "|", code: "Backslash", metaKey: true, shiftKey: true }), false)).toBe(true);
    expect(togglesPanel(key({ key: "Ž", code: "Backslash", ctrlKey: true, shiftKey: true }), false)).toBe(true);
    expect(togglesPanel(key({ key: "Ž", code: "Backslash", metaKey: true, shiftKey: true }), false)).toBe(true);
    expect(togglesPanel(key({ key: "\\", ctrlKey: true, shiftKey: true }), false)).toBe(true);
  });

  it("leaves Shift+AltGr for typing even when the browser reports Ctrl+Alt", () => {
    const mods = { ctrlKey: true, altKey: true, shiftKey: true };
    expect(togglesPanel(key({ ...mods, key: "\\", code: "KeyQ" }), false)).toBe(false);
    expect(togglesPanel(key({ ...mods, key: "|", code: "KeyW" }), false)).toBe(false);
    expect(togglesPanel(key({ ...mods, key: "\\" }), false)).toBe(false);
  });

  it("leaves the structure's Ctrl+\\, held keys, taken keys and an open dialog alone", () => {
    expect(togglesPanel(key({ key: "\\", code: "Backslash", ctrlKey: true }), false)).toBe(false);
    expect(togglesPanel(key({ key: "|", code: "Backslash", shiftKey: true }), false)).toBe(false);
    expect(togglesPanel(key({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true, repeat: true }), false)).toBe(false);
    expect(togglesPanel(key({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true, defaultPrevented: true }), false)).toBe(false);
    expect(togglesPanel(key({ key: "|", code: "Backslash", ctrlKey: true, shiftKey: true }), true)).toBe(false);
  });
});
