// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import { DEFAULT_COMFORT, followCaret, LINE_RATIOS, loadTypewriter, parseComfort, saveTypewriter, shouldFollowCaret, typewriterDelta, TYPEWRITER_KEY, worthScrolling } from "./typewriter";

describe("typewriter mode", () => {
  it("keeps the caret at 42 percent of the box", () => {
    expect(typewriterDelta(500, 100, 1000)).toBeCloseTo(-20);
    expect(typewriterDelta(520, 100, 1000)).toBeCloseTo(0);
    expect(typewriterDelta(900, 100, 1000)).toBeCloseTo(380);
    expect(typewriterDelta(600, 100, 1000, 0.5)).toBe(0);
  });
  it("holds the line at any of the three positions (ED-POB-59)", () => {
    expect(typewriterDelta(700, 100, 1000, LINE_RATIOS.middle)).toBe(100);
    expect(typewriterDelta(700, 100, 1000, LINE_RATIOS.standard)).toBeCloseTo(180);
    expect(typewriterDelta(700, 100, 1000, LINE_RATIOS.low)).toBeCloseTo(-70);
  });
  it("keeps position, paragraph focus and break reminder in the same key, and ignores what it does not know", () => {
    const setItem = vi.fn();
    const chosen = { position: "low", focus: "paragraph", pause: 30 } as const;
    saveTypewriter(false, { setItem }, chosen);
    expect(setItem).toHaveBeenCalledWith(TYPEWRITER_KEY, "0;p=low;f=1;b=30");
    expect(parseComfort({ getItem: () => "0;p=low;f=1;b=30" })).toEqual(chosen);
    expect(loadTypewriter({ getItem: () => "1;f=1" })).toBe(true);
    saveTypewriter(true, { setItem }, { ...DEFAULT_COMFORT, focus: "sentence" });
    expect(setItem).toHaveBeenLastCalledWith(TYPEWRITER_KEY, "1;f=s");
    expect(parseComfort({ getItem: () => "1;f=s" }).focus).toBe("sentence");
    expect(parseComfort({ getItem: () => "1;p=top;b=7" })).toEqual(DEFAULT_COMFORT);
    expect(parseComfort({ getItem: () => null })).toEqual(DEFAULT_COMFORT);
  });
  it("ignores sub-pixel moves", () => {
    expect(worthScrolling(0.4)).toBe(false);
    expect(worthScrolling(-1)).toBe(true);
  });
  it("follows only a point selection in the focused editor outside a composition", () => {
    expect(shouldFollowCaret({ collapsed: true, focused: true, composing: false })).toBe(true);
    expect(shouldFollowCaret({ collapsed: false, focused: true, composing: false })).toBe(false);
    expect(shouldFollowCaret({ collapsed: true, focused: false, composing: false })).toBe(false);
    expect(shouldFollowCaret({ collapsed: true, focused: true, composing: true })).toBe(false);
  });
  it("keeps the choice in this browser", () => {
    const setItem = vi.fn();
    saveTypewriter(true, { setItem });
    expect(setItem).toHaveBeenCalledWith(TYPEWRITER_KEY, "1");
    expect(loadTypewriter({ getItem: () => "1" })).toBe(true);
    expect(loadTypewriter({ getItem: () => null })).toBe(false);
    expect(loadTypewriter({ getItem: () => { throw new Error("blocked"); } })).toBe(false);
  });
  it("scrolls the box on a selection change, and stops after the stop function", () => {
    const box = document.createElement("div");
    box.getBoundingClientRect = () => ({ top: 100, height: 1000 }) as DOMRect;
    let top = 0;
    Object.defineProperty(box, "scrollTop", { get: () => top, set: (v: number) => { top = v; }, configurable: true });
    document.body.append(box);
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const stop = followCaret({ scrollBox: box, getCaretRect: () => ({ top: 900 }), isComposing: () => false, isCollapsed: () => true, isFocused: () => true });
    document.dispatchEvent(new Event("selectionchange"));
    frames.shift()?.(0);
    expect(box.scrollTop).toBe(380);
    stop();
    document.dispatchEvent(new Event("selectionchange"));
    expect(frames).toHaveLength(0);
    vi.unstubAllGlobals();
    box.remove();
  });
});
