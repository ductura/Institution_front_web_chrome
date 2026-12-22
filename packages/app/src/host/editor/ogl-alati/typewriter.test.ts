// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

import { followCaret, loadTypewriter, saveTypewriter, shouldFollowCaret, typewriterDelta, TYPEWRITER_KEY, worthScrolling } from "./typewriter";

describe("typewriter mode", () => {
  it("keeps the caret at 42 percent of the box", () => {
    expect(typewriterDelta(500, 100, 1000)).toBeCloseTo(-20);
    expect(typewriterDelta(520, 100, 1000)).toBeCloseTo(0);
    expect(typewriterDelta(900, 100, 1000)).toBeCloseTo(380);
    expect(typewriterDelta(600, 100, 1000, 0.5)).toBe(0);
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
