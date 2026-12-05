import { describe, expect, it } from "vitest";

import { onPregledWholeWork, requestPregledWholeWork, takePregledWholeWork } from "./pregled-view";

describe("whole-work scope request of the Pregled group", () => {
  it("reaches a mounted group once", () => {
    const target = new EventTarget();
    let taken = 0;
    const off = onPregledWholeWork(() => { taken += 1; }, target);
    requestPregledWholeWork(target);
    expect(taken).toBe(1);
    expect(takePregledWholeWork()).toBe(false);
    off();
    requestPregledWholeWork(target);
    expect(taken).toBe(1);
  });
  it("waits for a group that is not mounted yet, and is read once", () => {
    requestPregledWholeWork(new EventTarget());
    expect(takePregledWholeWork()).toBe(true);
    expect(takePregledWholeWork()).toBe(false);
  });
});
