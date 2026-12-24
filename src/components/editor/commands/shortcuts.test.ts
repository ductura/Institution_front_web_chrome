import { afterEach, describe, expect, it, vi } from "vitest";

import { requestShortcutList, SHORTCUT_LIST_EVENT, shortcutListGroups } from "./shortcut-definitions";
import { editorShortcut, shortcutGroups } from "./shortcuts";

const key = (event: Partial<KeyboardEvent>) => editorShortcut(event as KeyboardEvent);

describe("editor shortcuts", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens the palette and the list on both platforms", () => {
    expect(key({ key: "k", ctrlKey: true })).toBe("palette");
    expect(key({ key: "K", metaKey: true })).toBe("palette");
    expect(key({ key: "/", metaKey: true })).toBe("shortcuts");
    expect(key({ key: "F10", altKey: true })).toBe("toolbar");
  });

  it("goes back and forward after a jump, with the keys the platform leaves free (ED-POB-128)", () => {
    expect(key({ key: "ArrowLeft", altKey: true })).toBe("jumpBack");
    expect(key({ key: "ArrowRight", altKey: true })).toBe("jumpForward");
    expect(key({ key: "ArrowLeft", altKey: true, shiftKey: true })).toBeNull();
    expect(key({ key: "ArrowLeft", altKey: true, ctrlKey: true })).toBeNull();
    expect(key({ key: "ArrowLeft" })).toBeNull();
    const labels = shortcutGroups(false).flatMap(({ items }) => items.map((item) => item.label));
    expect(labels).toEqual(expect.arrayContaining(["Natrag na mjesto prije skoka", "Naprijed na mjesto skoka"]));
  });

  it("goes back and forward on a Mac with Ctrl+-, wherever the keyboard has the key (ED-POB-128)", () => {
    vi.stubGlobal("navigator", { platform: "MacIntel" });
    // Croatian: "-" is beside the full stop, and the place of the American "-" holds the apostrophe.
    for (const code of ["Slash", "Minus"]) {
      expect(key({ key: "-", code, ctrlKey: true })).toBe("jumpBack");
      expect(key({ key: "_", code, ctrlKey: true, shiftKey: true })).toBe("jumpForward");
      // macOS may leave out Shift from the character while Control is held.
      expect(key({ key: "-", code, ctrlKey: true, shiftKey: true })).toBe("jumpForward");
    }
    expect(key({ key: "'", code: "Minus", ctrlKey: true })).toBeNull();
    expect(key({ key: "?", code: "Minus", ctrlKey: true, shiftKey: true })).toBeNull();
    expect(key({ key: "-", code: "Slash", metaKey: true })).toBeNull();
    vi.stubGlobal("navigator", { platform: "Win32" });
    expect(key({ key: "-", code: "Slash", ctrlKey: true })).toBeNull();
  });

  it("opens find and replace with Ctrl+F, also for a locked work", () => {
    expect(key({ key: "f", ctrlKey: true })).toBe("find");
    expect(key({ key: "F", metaKey: true })).toBe("find");
    expect(key({ key: "f", ctrlKey: true, shiftKey: true })).toBeNull();
    expect(shortcutGroups(false).flatMap(({ items }) => items.map((item) => item.keys))).toContain("Ctrl+F");
  });

  it("answers the sample's Alt+M and Alt+F as additions, and only without Ctrl or Cmd (ED-OGL-3)", () => {
    expect(key({ key: "m", altKey: true })).toBe("comment");
    expect(key({ key: "F", altKey: true })).toBe("focus");
    expect(key({ key: "m", altKey: true, ctrlKey: true })).toBeNull();
    expect(key({ key: "f", altKey: true, shiftKey: true })).toBeNull();
    const keys = shortcutGroups(true).flatMap(({ items }) => items.map((item) => item.keys));
    expect(keys).toContain("Ctrl+Alt+M ili Alt+M");
    expect(keys).toContain("Ctrl+. ili Alt+F");
  });

  it("leaves composing, taken and different chords to their owner", () => {
    const chord = { key: "k", ctrlKey: true };
    expect(key({ ...chord, isComposing: true })).toBeNull();
    expect(key({ ...chord, defaultPrevented: true })).toBeNull();
    expect(key({ ...chord, shiftKey: true })).toBeNull();
    expect(key({ ...chord, altKey: true })).toBeNull();
    expect(key({ ...chord, repeat: true })).toBeNull();
  });

  it("omits writing keys for a locked work", () => {
    const keys = (editable: boolean) => shortcutGroups(editable).flatMap(({ items }) => items.map((item) => item.keys));
    expect(keys(true)).toContain("Ctrl+B");
    expect(keys(false)).not.toContain("Ctrl+B");
    expect(keys(false)).toContain("Ctrl+K");
  });

  it("draws the same list as the host: one definition, the same groups and rows (ED-03)", () => {
    for (const editable of [true, false]) {
      expect(shortcutGroups(editable)).toEqual(shortcutListGroups(editable).map(({ title, items }) =>
        ({ title, items: items.map(({ label, keys }) => ({ label, keys })) })));
    }
    expect(shortcutGroups(true).map(({ title }) => title)).toEqual(["Pisanje", "Kretanje i uređivanje", "Prikaz"]);
  });

  it("asks the page's one list to open, and says whether a host took it (ED-03)", () => {
    const page = new EventTarget();
    expect(requestShortcutList(page)).toBe(false);
    page.addEventListener(SHORTCUT_LIST_EVENT, (event) => event.preventDefault());
    expect(requestShortcutList(page)).toBe(true);
  });
});