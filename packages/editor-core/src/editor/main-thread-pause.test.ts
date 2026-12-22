import { describe, expect, it } from "vitest";

import { browserIdle, budgetedPause, IDLE_TIMEOUT_MS, idleTask, nextTask, noPause, type IdleScheduler } from "./main-thread-pause";

describe("PERF-2: the flush's pause", () => {
  it("waits for the next task only once the budget of work has run", async () => {
    let clock = 0;
    let waits = 0;
    const pause = budgetedPause({ budgetMs: 25, now: () => clock, nextTask: async () => void (waits += 1) });
    clock = 10;
    await pause();
    expect(waits).toBe(0);
    clock = 25;
    await pause();
    expect(waits).toBe(1);
    // The budget counts again from the last pause.
    clock = 40;
    await pause();
    expect(waits).toBe(1);
    clock = 50;
    await pause();
    expect(waits).toBe(2);
  });

  it("does not wait on a page no one sees, and the budget still starts again", async () => {
    let clock = 0;
    let waits = 0;
    let hidden = true;
    const pause = budgetedPause({ budgetMs: 25, now: () => clock, nextTask: async () => void (waits += 1), skip: () => hidden });
    clock = 30;
    await pause();
    expect(waits).toBe(0);
    hidden = false;
    clock = 40;
    await pause();
    expect(waits).toBe(0);
    clock = 55;
    await pause();
    expect(waits).toBe(1);
  });

  it("the next task comes after the microtasks queued before it", async () => {
    const order: string[] = [];
    const waited = nextTask().then(() => order.push("task"));
    void Promise.resolve().then(() => order.push("microtask"));
    await waited;
    expect(order).toEqual(["microtask", "task"]);
  });

  it("noPause resolves at once", async () => {
    await expect(noPause()).resolves.toBeUndefined();
  });
});

/** A page whose visibility the test sets; it tells its listeners as a browser does. */
function fakePage() {
  const listeners = new Set<() => void>();
  return {
    visibilityState: "visible",
    addEventListener: (_type: string, listener: () => void) => void listeners.add(listener),
    removeEventListener: (_type: string, listener: () => void) => void listeners.delete(listener),
    hide() {
      this.visibilityState = "hidden";
      for (const listener of [...listeners]) listener();
    },
    get listening() {
      return listeners.size;
    },
  };
}

describe("PERF-11B: idle callbacks", () => {
  it("browserIdle asks requestIdleCallback with a timeout, and is null without it", () => {
    const asked: { timeout: number }[] = [];
    const scope = { requestIdleCallback: (_work: unknown, options: { timeout: number }) => (asked.push(options), 1) };
    browserIdle(scope)!(() => undefined, 123);
    expect(asked).toEqual([{ timeout: 123 }]);
    expect(browserIdle({})).toBeNull();
  });

  it("idleTask waits for the idle period, at most IDLE_TIMEOUT_MS", async () => {
    let work: (() => void) | null = null;
    let timeout = 0;
    const idle: IdleScheduler = (run, ms) => {
      work = () => run({ didTimeout: false, timeRemaining: () => 10 });
      timeout = ms;
    };
    const page = fakePage();
    let done = false;
    const waited = idleTask({ idle, page }).then(() => void (done = true));
    await nextTask();
    expect(done).toBe(false);
    expect(timeout).toBe(IDLE_TIMEOUT_MS);
    work!();
    await waited;
    expect(page.listening).toBe(0);
  });

  it("idleTask ends at once when the page is hidden (pagehide saves without waiting)", async () => {
    const page = fakePage();
    const waited = idleTask({ idle: () => undefined, page });
    expect(page.listening).toBe(1);
    page.hide();
    await waited;
    expect(page.listening).toBe(0);
  });

  it("without idle callbacks idleTask is the next task", async () => {
    const order: string[] = [];
    const waited = idleTask({ idle: null, page: undefined }).then(() => order.push("task"));
    void Promise.resolve().then(() => order.push("microtask"));
    await waited;
    expect(order).toEqual(["microtask", "task"]);
  });

  it("the budget of a pause is under one frame (16 ms)", async () => {
    let clock = 0;
    let waits = 0;
    const pause = budgetedPause({ now: () => clock, nextTask: async () => void (waits += 1) });
    clock = 9;
    await pause();
    expect(waits).toBe(0);
    clock = 16;
    await pause();
    expect(waits).toBe(1);
  });
});
