import { describe, expect, it } from "vitest";
import { DEBOUNCE_MS, maxWait, saveDelay } from "./save-wait";

describe("when typed text is written to the device", () => {
  it("waits for a pause of 400 ms", () => {
    expect(DEBOUNCE_MS).toBe(400);
    expect(saveDelay(0, 0)).toBe(400);
  });

  it("does not wait past 2 s while the typing never pauses", () => {
    expect(saveDelay(1_700, 0)).toBe(300);
    expect(saveDelay(2_000, 0)).toBe(0);
    expect(saveDelay(9_000, 0)).toBe(0);
  });

  it("stretches with a slow write, never past 10 s", () => {
    expect(maxWait(50)).toBe(2_000);
    expect(maxWait(1_500)).toBe(7_500);
    expect(maxWait(4_000)).toBe(10_000);
    expect(maxWait(60_000)).toBe(10_000);
    expect(saveDelay(9_800, 60_000)).toBe(200);
    expect(saveDelay(10_000, 60_000)).toBe(0);
  });
});
