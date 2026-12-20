import { describe, expect, it } from "vitest";

import { ariaKeyShortcuts, displayKeys, SHORTCUTS, shortcutListGroups } from "./shortcut-definitions";

describe("editor shortcut definitions (WEB-1908)", () => {
  it("has unique command ids", () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
  });
  it("shows Ctrl on PC and Cmd on a Mac, with the Mac exception for redo", () => {
    const bold = SHORTCUTS.find((s) => s.id === "bold")!;
    const redo = SHORTCUTS.find((s) => s.id === "redo")!;
    expect(displayKeys(bold)).toBe("Ctrl+B");
    expect(displayKeys(bold, true)).toBe("Cmd+B");
    expect(displayKeys(redo)).toBe("Ctrl+Y");
    expect(displayKeys(redo, true)).toBe("Cmd+Shift+Z");
  });
  it("omits writing shortcuts for a locked work but keeps moving and view", () => {
    const ids = (editable: boolean) => shortcutListGroups(editable).flatMap((g) => g.items.map((i) => i.id));
    expect(ids(true)).toContain("bold");
    expect(ids(false)).not.toContain("bold");
    expect(ids(false)).toEqual(expect.arrayContaining(["palette", "find", "shortcuts", "close"]));
  });
  it("lists the shortcut list itself, reachable by keyboard", () => {
    expect(shortcutListGroups(false).flatMap((g) => g.items).find((i) => i.id === "shortcuts")?.keys).toContain("Ctrl+/");
  });
  it("gives aria-keyshortcuts from the same definition", () => {
    expect(ariaKeyShortcuts("undo")).toBe("Control+Z");
    expect(ariaKeyShortcuts("undo", true)).toBe("Meta+Z");
    expect(ariaKeyShortcuts("shortcuts")).toBe("Control+/");
    expect(ariaKeyShortcuts("nope")).toBeUndefined();
  });
  it("lists the prototype's remaining keys, all of them bound (ED-CIJELI, owner decision 3)", () => {
    const all = shortcutListGroups(true).flatMap((g) => g.items);
    const keysOf = (id: string) => all.find((i) => i.id === id)?.keys;
    expect(keysOf("comment")).toBe("Ctrl+Alt+M ili Alt+M");
    expect(keysOf("cleanText")).toBe("Ctrl+Alt+H");
    expect(keysOf("contextMenu")).toBe("Shift+F10");
    expect(keysOf("citeKey")).toBe("@");
    expect(keysOf("slashKey")).toBe("/");
    expect(shortcutListGroups(true, true).flatMap((g) => g.items).find((i) => i.id === "cleanText")?.keys).toBe("Cmd+Alt+H");
    // Writing keys are not offered for a locked work.
    expect(shortcutListGroups(false).flatMap((g) => g.items).map((i) => i.id)).not.toEqual(expect.arrayContaining(["cleanText", "comment"]));
  });
  it("lists the list keys and the link key, the v4-only ones only for a v4 work (ED-T2)", () => {
    const keys = (v4: boolean) => new Map(shortcutListGroups(true, false, v4).flatMap((g) => g.items).map((i) => [i.id, i.keys]));
    expect(keys(true).get("bulletList")).toBe("Ctrl+Shift+8");
    expect(keys(true).get("numberedList")).toBe("Ctrl+Shift+7");
    expect(keys(true).get("link")).toBe("Ctrl+Shift+K");
    expect(shortcutListGroups(true, true).flatMap((g) => g.items).find((i) => i.id === "link")?.keys).toBe("Cmd+Shift+K");
    expect(ariaKeyShortcuts("numberedList")).toBe("Control+Shift+7");
    expect(ariaKeyShortcuts("bulletList", true)).toBe("Meta+Shift+8");
    expect(keys(false).get("bulletList")).toBe("Ctrl+Shift+8");
    expect(keys(false).has("numberedList")).toBe(false);
    expect(keys(false).has("link")).toBe(false);
  });
  it("lists underline only for a writable v4 work with an active shortcut", () => {
    const key = (write: boolean, v4: boolean, enabled: boolean, mac = false) =>
      shortcutListGroups(write, mac, v4, enabled).flatMap((g) => g.items).find((i) => i.id === "underline")?.keys;
    expect(key(true, true, true)).toBe("Ctrl+U");
    expect(key(true, true, true, true)).toBe("Cmd+U");
    expect(key(false, true, true)).toBeUndefined();
    expect(key(true, false, true)).toBeUndefined();
    expect(key(true, true, false)).toBeUndefined();
  });
  it("lists the outline key once the structure rail answers it, also for a locked work (ED-112)", () => {
    const outline = (editable: boolean) => shortcutListGroups(editable).flatMap((g) => g.items).find((i) => i.id === "outline");
    expect(outline(true)?.keys).toBe("Ctrl+\\");
    expect(outline(false)?.keys).toBe("Ctrl+\\");
    expect(shortcutListGroups(true, true).flatMap((g) => g.items).find((i) => i.id === "outline")?.keys).toBe("Cmd+\\");
    expect(ariaKeyShortcuts("outline")).toBe("Control+\\");
  });
  it("lists the sentence and chapter moves (ED-33) only while the work can be written", () => {
    const keysOf = (editable: boolean) => shortcutListGroups(editable).flatMap((g) => g.items).map((i) => i.keys);
    expect(keysOf(true)).toEqual(expect.arrayContaining(["Alt+↑ ili ↓", "Alt+Shift+↑ ili ↓"]));
    expect(keysOf(false)).not.toContain("Alt+↑ ili ↓");
    expect(keysOf(false)).not.toContain("Alt+Shift+↑ ili ↓");
  });
});
