import { describe, expect, it } from "vitest";

import { budgetedPause, nextTask, noPause } from "./main-thread-pause";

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
