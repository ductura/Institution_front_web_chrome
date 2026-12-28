// @vitest-environment jsdom
// ED-CIJELI: Ctrl+Alt+H (prototype text2.js t2Clean) only answers its own chord.
import { describe, expect, it } from "vitest";

import { isCleanKey, listenCleanKey } from "./clean-key";

const press = (key: string, mods: Partial<KeyboardEventInit> = {}) =>
  new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...mods });

describe("clean-text key", () => {
  it("answers Ctrl+Alt+H on a PC and Cmd+Alt+H on a Mac, nothing else", () => {
    expect(isCleanKey(press("h", { ctrlKey: true, altKey: true }), false)).toBe(true);
    expect(isCleanKey(press("H", { ctrlKey: true, altKey: true }), false)).toBe(true);
    expect(isCleanKey(press("h", { metaKey: true, altKey: true }), true)).toBe(true);
    expect(isCleanKey(press("h", { metaKey: true, altKey: true }), false)).toBe(false);
    expect(isCleanKey(press("h", { ctrlKey: true }), false)).toBe(false);
    expect(isCleanKey(press("h", { altKey: true }), false)).toBe(false);
    expect(isCleanKey(press("h", { ctrlKey: true, altKey: true, shiftKey: true }), false)).toBe(false);
    expect(isCleanKey(press("m", { ctrlKey: true, altKey: true }), false)).toBe(false);
  });

  it("answers by the physical key when Alt+H types another character", () => {
    const other = { key: "˛", code: "KeyH", ctrlKey: true, altKey: true, shiftKey: false, metaKey: false };
    expect(isCleanKey(other, false)).toBe(true);
  });

  it("leaves AltGraph and dead keys to the input field even on physical H", () => {
    const field = document.createElement("input");
    const page = document.implementation.createHTMLDocument();
    page.body.append(field);
    let count = 0;
    const stop = listenCleanKey(() => { count += 1; }, page);
    const mods = { code: "KeyH", ctrlKey: true, altKey: true };
    const altGr = press("ħ", { ...mods, modifierAltGraph: true });
    expect(altGr.getModifierState("AltGraph")).toBe(true);
    for (const event of [altGr, press("Dead", mods)]) {
      field.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(count).toBe(0);
    }
    field.dispatchEvent(press("h", mods));
    expect(count).toBe(1);
    stop();
  });

  it("toggles once per press and stops listening", () => {
    const page = new EventTarget() as unknown as Document;
    let count = 0;
    const stop = listenCleanKey(() => { count += 1; }, page);
    const event = press("h", { ctrlKey: true, altKey: true });
    page.dispatchEvent(event);
    expect(count).toBe(1);
    expect(event.defaultPrevented).toBe(true);
    stop();
    page.dispatchEvent(press("h", { ctrlKey: true, altKey: true }));
    expect(count).toBe(1);
  });
});
