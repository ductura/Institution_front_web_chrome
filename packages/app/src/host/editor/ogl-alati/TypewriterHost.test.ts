// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { mountTypewriter, scrollBoxOf } from "./TypewriterHost";

afterEach(() => { document.body.innerHTML = ""; vi.restoreAllMocks(); });

const setup = (focused = true) => {
  const box = document.createElement("div");
  box.setAttribute("data-work-scroll", "");
  const dom = document.createElement("div");
  box.append(dom);
  document.body.append(box);
  let top = 0;
  Object.defineProperty(box, "scrollTop", { get: () => top, set: (v: number) => { top = v; }, configurable: true });
  box.getBoundingClientRect = () => ({ top: 100, height: 500 }) as DOMRect;
  const editor = {
    isDestroyed: false,
    state: { selection: { head: 1, empty: true } },
    view: { dom, composing: false, hasFocus: () => focused, coordsAtPos: () => ({ top: 700 }) },
  };
  return { box, editor, scroll: () => top };
};

describe("typewriter host (ED-OGL-7)", () => {
  it("finds the scroll box of the sheet", () => {
    const { box, editor } = setup();
    expect(scrollBoxOf(editor.view.dom)).toBe(box);
    expect(scrollBoxOf(document.createElement("div"))).toBeNull();
  });
  it("keeps the caret at 42 percent, gives room below, and gives it back on stop", () => {
    vi.stubGlobal("requestAnimationFrame", (fn: () => void) => { fn(); return 1; });
    const { box, editor, scroll } = setup();
    const stop = mountTypewriter(editor);
    expect(box.style.paddingBottom).toBe("38vh");
    document.dispatchEvent(new Event("selectionchange"));
    expect(scroll()).toBe(700 - 100 - 500 * 0.42);
    stop?.();
    expect(box.style.paddingBottom).toBe("");
    vi.unstubAllGlobals();
  });
  it("does nothing without a scroll box", () => {
    const { editor } = setup();
    editor.view.dom = document.createElement("div");
    expect(mountTypewriter(editor)).toBeNull();
  });
});
