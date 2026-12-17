import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scheduleOpeningPreview } from "./opening-preview";

describe("opening preview", () => {
  let paint: () => void;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (fn: () => void) => { paint = fn; return 1; });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("offers once in a task after the first frame", () => {
    const offer = vi.fn();
    scheduleOpeningPreview(new AbortController().signal, () => 1, offer);
    paint();
    expect(offer).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect(offer).toHaveBeenCalledTimes(1);
  });

  it("does not hold a background tab indefinitely or replay when it becomes visible", () => {
    const offer = vi.fn();
    scheduleOpeningPreview(new AbortController().signal, () => 1, offer);
    vi.advanceTimersByTime(250);
    expect(offer).toHaveBeenCalledTimes(1);
    paint();
    vi.runAllTimers();
    expect(offer).toHaveBeenCalledTimes(1);
  });

  it("never overwrites a newer edit with the opening snapshot", () => {
    const offer = vi.fn();
    let edits = 3;
    scheduleOpeningPreview(new AbortController().signal, () => edits, offer);
    paint();
    edits++;
    vi.runAllTimers();
    expect(offer).not.toHaveBeenCalled();
  });

  it.each(["before", "after"])("cancels when the sheet closes %s the frame", when => {
    const offer = vi.fn();
    const controller = new AbortController();
    scheduleOpeningPreview(controller.signal, () => 1, offer);
    if (when === "before") controller.abort();
    paint();
    controller.abort();
    vi.runAllTimers();
    expect(offer).not.toHaveBeenCalled();
  });
});
