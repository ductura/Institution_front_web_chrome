import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { trailingDebounce } from "./trailing-debounce";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** One frame and the task after it. */
const frame = () => vi.advanceTimersByTime(20);

describe("trailingDebounce", () => {
  it("never runs inside the call: a lone call runs after the next frame", () => {
    const work = vi.fn();
    const d = trailingDebounce(work, 250);
    d.run();
    expect(work).not.toHaveBeenCalled();
    frame();
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("folds calls that follow each other into one run once they stop for the window", () => {
    const work = vi.fn();
    const d = trailingDebounce(work, 250);
    d.run();
    frame();
    expect(work).toHaveBeenCalledTimes(1);
    // Typing: a call every 70 ms for a second never walks the document between two letters.
    for (let i = 0; i < 14; i++) { vi.advanceTimersByTime(70); d.run(); }
    expect(work).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(249);
    expect(work).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1);
    expect(work).toHaveBeenCalledTimes(2);
    // A quiet window ends without a run; the next lone call runs after the next frame again.
    vi.advanceTimersByTime(1000);
    expect(work).toHaveBeenCalledTimes(2);
    d.run();
    frame();
    expect(work).toHaveBeenCalledTimes(3);
  });

  it("does not run after cancel, waiting for the frame or for the pause", () => {
    const work = vi.fn();
    const d = trailingDebounce(work, 250);
    d.run();
    d.cancel();
    vi.advanceTimersByTime(1000);
    expect(work).not.toHaveBeenCalled();
    d.run(); frame(); d.run();
    d.cancel();
    vi.advanceTimersByTime(1000);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("still runs once the calls stop when the clock stands still (a fixed test clock)", () => {
    vi.spyOn(Date, "now").mockReturnValue(10_000);
    const work = vi.fn();
    const d = trailingDebounce(work, 250);
    for (let i = 0; i < 6; i++) { d.run(); vi.advanceTimersByTime(70); }
    expect(work).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(500);
    expect(work).toHaveBeenCalledTimes(2);
  });
});
