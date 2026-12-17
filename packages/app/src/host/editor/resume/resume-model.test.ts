import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clampHead, clampScroll, readResume, resumeKey, throttleTrailing, writeResume, type ResumeStorage } from "./resume-model";

const memory = (): ResumeStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => { data.set(k, v); } };
};

describe("resume position model", () => {
  it("round-trips a position per work id", () => {
    const s = memory();
    writeResume(s, "a", { head: 12, scroll: 340 });
    writeResume(s, "b", { head: 3, scroll: 0 });
    expect(readResume(s, "a")).toEqual({ head: 12, scroll: 340 });
    expect(readResume(s, "b")).toEqual({ head: 3, scroll: 0 });
    expect(s.data.has(resumeKey("a"))).toBe(true);
  });

  it("ignores missing, broken and malformed values", () => {
    const s = memory();
    expect(readResume(s, "a")).toBeNull();
    s.data.set(resumeKey("a"), "{not json");
    expect(readResume(s, "a")).toBeNull();
    s.data.set(resumeKey("a"), JSON.stringify({ head: -1, scroll: 2 }));
    expect(readResume(s, "a")).toBeNull();
    s.data.set(resumeKey("a"), JSON.stringify({ head: "x", scroll: 2 }));
    expect(readResume(s, "a")).toBeNull();
    expect(readResume(null, "a")).toBeNull();
  });

  it("survives a storage that throws", () => {
    const bad: ResumeStorage = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); } };
    expect(() => writeResume(bad, "a", { head: 1, scroll: 1 })).not.toThrow();
    expect(readResume(bad, "a")).toBeNull();
  });

  it("clamps the caret and the scroll into what exists now", () => {
    expect(clampHead(500, 40)).toBe(39);
    expect(clampHead(0, 40)).toBe(1);
    expect(clampHead(10, 40)).toBe(10);
    expect(clampHead(5, 0)).toBe(1);
    expect(clampScroll(900, 300)).toBe(300);
    expect(clampScroll(50, -20)).toBe(0);
    expect(clampScroll(50, 300)).toBe(50);
  });
});

describe("throttleTrailing", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("runs once per window and flush runs a pending call now", () => {
    const run = vi.fn();
    const t = throttleTrailing(run, 400);
    t.call(); t.call(); t.call();
    expect(run).not.toHaveBeenCalled();
    vi.advanceTimersByTime(400);
    expect(run).toHaveBeenCalledTimes(1);
    t.call();
    t.flush();
    expect(run).toHaveBeenCalledTimes(2);
    t.flush();
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("cancel drops a pending call", () => {
    const run = vi.fn();
    const t = throttleTrailing(run, 400);
    t.call(); t.cancel();
    vi.advanceTimersByTime(1000);
    expect(run).not.toHaveBeenCalled();
  });
});
