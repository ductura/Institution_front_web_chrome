import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { trailingDebounce } from "./trailing-debounce";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe("trailingDebounce", () => {
  it("runs the first call at once and folds the rest into one run at the end of the window", () => {
    const work = vi.fn();
    const d = trailingDebounce(work, 250);
    d.run();
    expect(work).toHaveBeenCalledTimes(1);
    d.run(); d.run(); d.run();
    expect(work).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(250);
    expect(work).toHaveBeenCalledTimes(2);
    // A quiet window ends without a run; the next call is immediate again.
    vi.advanceTimersByTime(1000);
    expect(work).toHaveBeenCalledTimes(2);
    d.run();
    expect(work).toHaveBeenCalledTimes(3);
  });

  it("does not run after cancel", () => {
    const work = vi.fn();
    const d = trailingDebounce(work, 250);
    d.run(); d.run();
    d.cancel();
    vi.advanceTimersByTime(1000);
    expect(work).toHaveBeenCalledTimes(1);
  });
});
