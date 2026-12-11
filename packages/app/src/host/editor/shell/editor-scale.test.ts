import { describe, expect, it } from "vitest";

import { EDITOR_SCALE_VAR, editorScale, followEditorScale, zoomOf } from "./editor-scale";

describe("editorScale", () => {
  it("stays 1 up to the 1440 px base and on a window without height", () => {
    expect(editorScale(400, 800)).toBe(1);
    expect(editorScale(1440, 900)).toBe(1);
    expect(editorScale(1920, 0)).toBe(1);
  });

  it("grows with the narrower of width and height, rounded to hundredths", () => {
    expect(editorScale(1920, 1080)).toBe(1.33);
    expect(editorScale(2560, 1440)).toBe(1.78);
    // A wide, short window: the height holds it back.
    expect(editorScale(2560, 800)).toBe(1.05);
  });

  it("never shrinks below 1 and stops at 2", () => {
    expect(editorScale(1920, 600)).toBe(1);
    expect(editorScale(5120, 2880)).toBe(2);
  });
});

describe("zoomOf", () => {
  it("reads currentCSSZoom and falls back to 1", () => {
    expect(zoomOf({ currentCSSZoom: 1.5 } as unknown as Element)).toBe(1.5);
    expect(zoomOf({} as Element)).toBe(1);
    expect(zoomOf({ currentCSSZoom: 0 } as unknown as Element)).toBe(1);
  });
});

/** A window and an <html> that only do what followEditorScale needs. */
function fakeWindow(width: number, height: number) {
  const vars = new Map<string, string>();
  const listeners = new Set<() => void>();
  const frames: (() => void)[] = [];
  let resizes = 0;
  const win = {
    innerWidth: width,
    innerHeight: height,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
    dispatchEvent: () => { resizes += 1; return true; },
    requestAnimationFrame: (fn: () => void) => frames.push(fn),
    cancelAnimationFrame: () => { frames.length = 0; },
  };
  const root = { style: {
    getPropertyValue: (k: string) => vars.get(k) ?? "",
    setProperty: (k: string, v: string) => { vars.set(k, v); },
    removeProperty: (k: string) => { vars.delete(k); return ""; },
  } };
  const resize = (w: number, h: number) => {
    win.innerWidth = w;
    win.innerHeight = h;
    for (const fn of listeners) fn();
    while (frames.length) frames.shift()!();
  };
  return { win: win as unknown as Window, root: root as unknown as HTMLElement, vars, listeners, resize, resizes: () => resizes };
}

describe("followEditorScale", () => {
  it("sets the scale at once and follows the window", () => {
    const f = fakeWindow(1920, 1080);
    const stop = followEditorScale(f.win, f.root);
    expect(f.vars.get(EDITOR_SCALE_VAR)).toBe("1.33");
    f.resize(1440, 900);
    expect(f.vars.get(EDITOR_SCALE_VAR)).toBe("1");
    stop();
  });

  it("asks the editor to measure again when the scale changes, and not at 1 from the start", () => {
    const f = fakeWindow(1200, 800);
    const stop = followEditorScale(f.win, f.root);
    expect(f.resizes()).toBe(0);
    f.resize(1920, 1080);
    expect(f.resizes()).toBe(1);
    f.resize(1440, 900);
    expect(f.resizes()).toBe(2);
    stop();
  });

  it("leaves nothing behind when stopped", () => {
    const f = fakeWindow(1920, 1080);
    const stop = followEditorScale(f.win, f.root);
    stop();
    expect(f.vars.has(EDITOR_SCALE_VAR)).toBe(false);
    expect(f.listeners.size).toBe(0);
  });
});
