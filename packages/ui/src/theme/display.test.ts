// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyDisplay, browserStorage, DEFAULT_DISPLAY, DISPLAY_EVENT, DISPLAY_KEY, onDisplayChange, parseDisplay, readDisplay, reducedMotion, saveDisplay, textScale,
  type DisplayPrefs,
} from "./display";

const root = document.documentElement;
const memory = () => {
  const kept = new Map<string, string>();
  return { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};

afterEach(() => {
  for (const name of ["data-display-motion", "data-display-contrast", "data-display-spacing"]) root.removeAttribute(name);
  vi.unstubAllGlobals();
});

describe("parseDisplay", () => {
  it("keeps the defaults for nothing, bad JSON and the wrong shape", () => {
    for (const raw of [null, undefined, "", "{", "[]", "3", "null"]) expect(parseDisplay(raw)).toEqual(DEFAULT_DISPLAY);
  });

  it("takes each known step and drops each unknown one alone", () => {
    expect(parseDisplay(JSON.stringify({ textSize: "130", motion: "fast", contrast: "more", spacing: 2 }))).toEqual({
      ...DEFAULT_DISPLAY, textSize: "130", contrast: "more",
    });
  });

  it("never reads inherited keys", () => {
    expect(parseDisplay('{"__proto__":{"textSize":"130"}}')).toEqual(DEFAULT_DISPLAY);
  });
});

describe("textScale", () => {
  it("is the multiplier of the shell", () => {
    expect([textScale({ textSize: "100" }), textScale({ textSize: "115" }), textScale({ textSize: "130" })]).toEqual([1, 1.15, 1.3]);
  });
});

describe("readDisplay", () => {
  it("never throws when storage does", () => {
    expect(readDisplay(() => ({ getItem: () => { throw new Error("blocked"); } }))).toEqual(DEFAULT_DISPLAY);
    expect(readDisplay(() => undefined)).toEqual(DEFAULT_DISPLAY);
  });
});

describe("applyDisplay", () => {
  it("writes the chosen steps on <html> and removes the defaults; the text size is no attribute", () => {
    applyDisplay(root, { textSize: "130", motion: "reduce", contrast: "more", spacing: "wide" });
    expect(root.getAttribute("data-display-motion")).toBe("reduce");
    expect(root.getAttribute("data-display-contrast")).toBe("more");
    expect(root.getAttribute("data-display-spacing")).toBe("wide");
    expect(root.hasAttribute("data-display-textsize")).toBe(false);
    applyDisplay(root, DEFAULT_DISPLAY);
    expect(root.hasAttribute("data-display-motion") || root.hasAttribute("data-display-contrast") || root.hasAttribute("data-display-spacing")).toBe(false);
  });
});

describe("saveDisplay and onDisplayChange", () => {
  it("keeps, applies and announces in this tab", () => {
    const storage = memory();
    const heard: DisplayPrefs[] = [];
    const stop = onDisplayChange((p) => heard.push(p));
    const next: DisplayPrefs = { ...DEFAULT_DISPLAY, textSize: "115", contrast: "more" };
    saveDisplay(next, () => storage);
    expect(parseDisplay(storage.getItem(DISPLAY_KEY))).toEqual(next);
    expect(root.getAttribute("data-display-contrast")).toBe("more");
    expect(heard).toEqual([next]);
    stop();
    window.dispatchEvent(new CustomEvent(DISPLAY_EVENT, { detail: next }));
    expect(heard).toHaveLength(1);
  });

  it("still applies when storage refuses", () => {
    saveDisplay({ ...DEFAULT_DISPLAY, spacing: "wide" }, () => ({ setItem: () => { throw new Error("full"); } }));
    expect(root.getAttribute("data-display-spacing")).toBe("wide");
  });

  it("goes back to the defaults when another tab clears the storage (an event without a key)", () => {
    const heard: DisplayPrefs[] = [];
    const stop = onDisplayChange((p) => heard.push(p));
    window.dispatchEvent(new StorageEvent("storage", { key: null, newValue: null }));
    stop();
    expect(heard).toEqual([DEFAULT_DISPLAY]);
  });

  it("follows another tab through the storage event, only for its own key", () => {
    const heard: DisplayPrefs[] = [];
    const stop = onDisplayChange((p) => heard.push(p));
    window.dispatchEvent(new StorageEvent("storage", { key: "other", newValue: "{}" }));
    window.dispatchEvent(new StorageEvent("storage", { key: DISPLAY_KEY, newValue: JSON.stringify({ motion: "reduce" }) }));
    stop();
    expect(heard).toEqual([{ ...DEFAULT_DISPLAY, motion: "reduce" }]);
  });
});

describe("browserStorage", () => {
  it("is undefined, not an error, when the browser blocks even reaching it", () => {
    const own = Object.getOwnPropertyDescriptor(globalThis, "localStorage")!;
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get() { throw new DOMException("blocked", "SecurityError"); } });
    try {
      expect(browserStorage()).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, "localStorage", own);
    }
    expect(browserStorage()).toBe(localStorage);
  });
});

describe("reducedMotion", () => {
  it("is true by the profile even when the system moves", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    expect(reducedMotion()).toBe(false);
    root.setAttribute("data-display-motion", "reduce");
    expect(reducedMotion()).toBe(true);
  });

  it("follows the system, and is false without matchMedia", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    expect(reducedMotion()).toBe(true);
    vi.stubGlobal("matchMedia", () => { throw new Error("none"); });
    expect(reducedMotion()).toBe(false);
  });
});
