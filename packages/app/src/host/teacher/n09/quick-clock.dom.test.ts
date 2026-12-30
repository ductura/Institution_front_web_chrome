// @vitest-environment jsdom
// The quick review's clock: a hidden tab holds the step, and coming back never rushes through what was missed.
import { act, createElement as h, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Speed } from "./model";
import { useQuickClock } from "./quick-clock";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PLAN = [1, 2, 3, 4, 5].map((index) => ({ index, ms: 1000 }));
let root: Root | null = null;
let shown = 0;
let playing = false;
let hidden = false;

function Harness({ plan, speed }: { plan: typeof PLAN; speed: Speed }) {
  const [n, setN] = useState(1);
  const [on, setOn] = useState(true);
  shown = n;
  playing = on;
  useQuickClock(plan, n, speed, on, null, null, setN, setOn, noMark);
  return null;
}
const noMark = () => {};

const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const setHidden = (value: boolean) => act(() => { hidden = value; document.dispatchEvent(new Event("visibilitychange")); });
const mount = (plan = PLAN, speed: Speed = 1) => act(() => { root = createRoot(document.body.appendChild(document.createElement("div"))); root.render(h(Harness, { plan, speed })); });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  hidden = false;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  Reflect.deleteProperty(document, "hidden");
  vi.useRealTimers();
});

describe("useQuickClock", () => {
  it.each([[1, 3999], [64, 62], [128, 31]] as const)(
    "holds captions for the full reading interval at %d× from a fractional start", (speed, before) => {
      const now = vi.spyOn(performance, "now").mockReturnValue(30000.2);
      try {
        mount([1, 2].map(index => ({ index, ms: 4000, captioned: true })), speed);
        pass(before);
        expect(shown).toBe(1);
        pass(1);
        expect(shown).toBe(2);
        pass(before);
        expect(playing).toBe(true);
        pass(1);
        expect(playing).toBe(false);
      } finally { now.mockRestore(); }
    });

  it("steps through the plan and stops after the last step", () => {
    mount();
    for (const next of [2, 3, 4, 5]) { pass(1000); expect(shown).toBe(next); }
    pass(1000);
    expect({ shown, playing }).toEqual({ shown: 5, playing: false });
  });

  it("holds the step while the tab is hidden and gives it its whole time on return", () => {
    mount();
    pass(1000);
    pass(600);
    setHidden(true);
    pass(60_000);
    expect({ shown, playing }).toEqual({ shown: 2, playing: true });
    setHidden(false);
    pass(999);
    expect(shown).toBe(2);
    pass(1);
    expect(shown).toBe(3);
    pass(999);
    expect(shown).toBe(3);
  });

  it("does not start in a tab that is already hidden", () => {
    hidden = true;
    mount();
    pass(10_000);
    expect(shown).toBe(1);
    setHidden(false);
    pass(1000);
    expect(shown).toBe(2);
  });
});
