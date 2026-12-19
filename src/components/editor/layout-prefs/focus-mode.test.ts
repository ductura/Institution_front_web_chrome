// @vitest-environment node
import { Editor } from "@tiptap/core";
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_SHORTCUT_GROUPS } from "@ductura/ui";
import { createEditorExtensionsV2 } from "@/editor";

import { paletteActions } from "../commands/palette";
import { shortcutGroups } from "../commands/shortcuts";
import { FOCUS_MODE_EVENT, requestedFocus, requestFocusMode, toggleFocusMode, togglesFocus } from "./focus-mode";

/** WEB-1605 part 3: focus mode on with Ctrl+. or the palette, off with Ctrl+. or Esc (criterion 3). */

const key = (event: Partial<KeyboardEvent>) => ({
  ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, defaultPrevented: false, isComposing: false, repeat: false, key: "",
  ...event,
});

describe("focus mode keys", () => {
  it("Ctrl+. and Cmd+. turn it on and off", () => {
    expect(togglesFocus(key({ key: ".", ctrlKey: true }), false, false)).toBe(true);
    expect(togglesFocus(key({ key: ".", metaKey: true }), true, false)).toBe(true);
  });

  it("Esc gives the panels back, and does nothing outside focus mode", () => {
    expect(togglesFocus(key({ key: "Escape" }), true, false)).toBe(true);
    expect(togglesFocus(key({ key: "Escape" }), false, false)).toBe(false);
  });

  it("an open dialog, a taken key, composing and other chords are left alone", () => {
    const chord = key({ key: ".", ctrlKey: true });
    expect(togglesFocus(key({ key: "Escape" }), true, true)).toBe(false);
    expect(togglesFocus({ ...chord, defaultPrevented: true }, false, false)).toBe(false);
    expect(togglesFocus({ ...chord, isComposing: true }, false, false)).toBe(false);
    expect(togglesFocus({ ...chord, repeat: true }, false, false)).toBe(false);
    expect(togglesFocus({ ...chord, shiftKey: true }, false, false)).toBe(false);
    expect(togglesFocus({ ...chord, altKey: true }, false, false)).toBe(false);
    expect(togglesFocus(key({ key: "." }), false, false)).toBe(false);
  });
});

describe("focus mode from the palette", () => {
  it("the palette action sends the request the layout listens for", () => {
    const target = new EventTarget();
    const heard = vi.fn();
    target.addEventListener(FOCUS_MODE_EVENT, heard);
    requestFocusMode(target);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("the toolbar button, palette and Alt+F switch it; a plain request turns it on, a named one sets it (ED-OGL-15)", () => {
    const target = new EventTarget();
    const heard: Event[] = [];
    target.addEventListener(FOCUS_MODE_EVENT, (event) => heard.push(event));
    toggleFocusMode(target);
    requestFocusMode(target);
    requestFocusMode(target, false);
    expect(requestedFocus(heard[0], false)).toBe(true);
    expect(requestedFocus(heard[0], true)).toBe(false);
    expect(requestedFocus(heard[1], true)).toBe(true);
    expect(requestedFocus(heard[1], false)).toBe(true);
    expect(requestedFocus(heard[2], true)).toBe(false);
    expect(requestedFocus(new Event(FOCUS_MODE_EVENT), false)).toBe(true);
  });

  it("the palette's Način fokusa switches it, so the same command also leaves focus mode", () => {
    const page = new EventTarget();
    const heard: Event[] = [];
    page.addEventListener(FOCUS_MODE_EVENT, (event) => heard.push(event));
    const editor = new Editor({ element: null, extensions: createEditorExtensionsV2(),
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ogledni tekst." }] }] } });
    const focus = paletteActions(editor as never, () => {}).find((action) => action.id === "focus")!;
    vi.stubGlobal("document", page);
    try {
      focus.run!();
    } finally {
      vi.unstubAllGlobals();
    }
    expect(heard).toHaveLength(1);
    expect(requestedFocus(heard[0], true)).toBe(false);
  });

  it("is enabled in the palette and listed with its keys, also for a locked work", () => {
    const editor = new Editor({ element: null, extensions: createEditorExtensionsV2(), editable: false,
      content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Ogledni tekst." }] }] } });
    const focus = paletteActions(editor as never, () => {}).find((action) => action.id === "focus");
    expect(focus?.disabled).toBe(false);
    expect(DEFAULT_SHORTCUT_GROUPS.flatMap(({ items }) => items).some(({ keys }) => keys === "Ctrl+.")).toBe(true);
    // ED-OGL-3 lists the sample's Alt+F next to ours: "Ctrl+. ili Alt+F".
    expect(shortcutGroups(false).flatMap(({ items }) => items.map((item) => item.keys)).some((keys) => keys.startsWith("Ctrl+."))).toBe(true);
  });
});
