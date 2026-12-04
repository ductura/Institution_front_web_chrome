import { describe, expect, it, vi } from "vitest";
import { mayWarmEditor, mayWarmStudentHome, mayWarmPublicRoute, schedulePublicWarmup, type IdleBrowser } from "./idle-preload.ts";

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

  it("warms heavy editor modules only on a sufficiently wide, non-low-memory device", () => {
    expect(mayWarmEditor({ innerWidth: 1200, navigator: { onLine: true, deviceMemory: 8 } })).toBe(true);
    expect(mayWarmEditor({ innerWidth: 400, navigator: { onLine: true, deviceMemory: 8 } })).toBe(false);
    expect(mayWarmEditor({ innerWidth: 1200, navigator: { onLine: true, deviceMemory: 2 } })).toBe(false);
    expect(mayWarmEditor({ innerWidth: 1200, navigator: { onLine: true } })).toBe(true);
    expect(mayWarmEditor({ navigator: { onLine: true } })).toBe(false);
  });

  it("does not schedule from a teacher, unresolved institution, or another route", () => {
    const home = "/fakultet/demo/zadaci";
    expect(mayWarmStudentHome("student", "demo", home, home)).toBe(true);
    expect(mayWarmStudentHome("teacher", "demo", home, home)).toBe(false);
    expect(mayWarmStudentHome(null, "demo", home, home)).toBe(false);
    expect(mayWarmStudentHome("student", null, home, home)).toBe(false);
    expect(mayWarmStudentHome("student", "demo", "/rad/demo", home)).toBe(false);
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

  it("rechecks device eligibility before doing expensive work", () => {
    const f = fixture();
    const warm = vi.fn();
    let eligible = true;
    schedulePublicWarmup(f.browser, warm, () => eligible);
    f.load();
    eligible = false;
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
