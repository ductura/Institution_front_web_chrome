// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { keepGutter, readGutter, watchGutter } from "./gutter-pref";

afterEach(() => window.localStorage.clear());

describe("gutter preference", () => {
  it("is off until the person turns it on, and tells those who follow it", () => {
    expect(readGutter()).toBe(false);
    const heard = vi.fn();
    const stop = watchGutter(heard);
    keepGutter(false);
    expect(readGutter()).toBe(false);
    expect(heard).toHaveBeenCalledWith(false);
    keepGutter(true);
    expect(readGutter()).toBe(true);
    stop();
    keepGutter(false);
    expect(heard).toHaveBeenCalledTimes(2);
  });
});
