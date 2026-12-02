import { describe, expect, it, vi } from "vitest";
import { mayWarmPublicRoute, schedulePublicWarmup, type IdleBrowser } from "./idle-preload.ts";

describe("public route warmup", () => {
  it("requires a visible, online, fast connection without data saving", () => {
    const fast = { effectiveType: "4g", downlink: 10 };
    expect(mayWarmPublicRoute(fast, true, true)).toBe(true);
    for (const connection of [undefined, { effectiveType: "3g" }, { ...fast, downlink: 1.6 }, { ...fast, saveData: true }]) {
      expect(mayWarmPublicRoute(connection, true, true)).toBe(false);
    }
    expect(mayWarmPublicRoute(fast, false, true)).toBe(false);
    expect(mayWarmPublicRoute(fast, true, false)).toBe(false);
  });

  function fixture() {
    let load: (() => void) | undefined;
    let idle: IdleRequestCallback | undefined;
    const document = { readyState: "loading" as DocumentReadyState, visibilityState: "visible" as DocumentVisibilityState };
    const navigator = { onLine: true, connection: { effectiveType: "4g", downlink: 10, saveData: false } };
    const cancel = vi.fn();
    const browser = {
      document, navigator,
      addEventListener: (_: string, listener: () => void) => { load = listener; },
      removeEventListener: () => { load = undefined; },
      requestIdleCallback: (callback: IdleRequestCallback) => { idle = callback; return 1; },
      cancelIdleCallback: cancel,
    } as unknown as IdleBrowser;
    return { browser, document, navigator, cancel, load: () => load?.(), idle: () => idle?.({ didTimeout: false, timeRemaining: () => 10 }) };
  }

  it("waits for page load and idle time", () => {
    const f = fixture();
    const warm = vi.fn();
    schedulePublicWarmup(f.browser, warm);
    f.idle();
    expect(warm).not.toHaveBeenCalled();
    f.load();
    expect(warm).not.toHaveBeenCalled();
    f.idle();
    expect(warm).toHaveBeenCalledOnce();
  });

  it("rechecks network conditions at idle time", () => {
    const f = fixture();
    const warm = vi.fn();
    schedulePublicWarmup(f.browser, warm);
    f.load();
    f.navigator.connection.saveData = true;
    f.idle();
    expect(warm).not.toHaveBeenCalled();
  });

  it("cancels outstanding work when the route unmounts", () => {
    const f = fixture();
    const warm = vi.fn();
    const stop = schedulePublicWarmup(f.browser, warm);
    f.load();
    stop();
    f.idle();
    expect(f.cancel).toHaveBeenCalledWith(1);
    expect(warm).not.toHaveBeenCalled();
  });
});
