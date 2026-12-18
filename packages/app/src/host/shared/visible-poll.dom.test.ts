// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { backoffGap, visiblePoll, type VisiblePoll } from "./visible-poll";

const BASE = 60_000;
const MAX = 300_000;
let hidden = false;
let poll: VisiblePoll | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
});
afterEach(() => {
  poll?.stop();
  poll = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const setHidden = (value: boolean) => { hidden = value; document.dispatchEvent(new Event("visibilitychange")); };
const start = (read: () => Promise<boolean> | boolean, onHide?: () => void) => { poll = visiblePoll({ read, baseMs: BASE, maxMs: MAX, onHide }); };

it("doubles the gap after each unchanged answer up to the maximum", () => {
  expect([0, 1, 2, 3, 10].map((quiet) => backoffGap(BASE, MAX, quiet))).toEqual([60_000, 120_000, 240_000, 300_000, 300_000]);
});

it("sends no request while the tab is hidden, for any length of time", async () => {
  const read = vi.fn(async () => true);
  start(read);
  setHidden(true);
  await vi.advanceTimersByTimeAsync(24 * 60 * 60_000);
  expect(read).not.toHaveBeenCalled();
});

it("never starts a timer when it is created in a hidden tab", async () => {
  hidden = true;
  const read = vi.fn(async () => true);
  start(read);
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(read).not.toHaveBeenCalled();
});

it("reads once at once on return, then counts the quiet answers anew", async () => {
  const read = vi.fn(async () => false);
  start(read);
  await vi.advanceTimersByTimeAsync(BASE);
  await vi.advanceTimersByTimeAsync(2 * BASE);
  expect(read).toHaveBeenCalledTimes(2);
  setHidden(true);
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(read).toHaveBeenCalledTimes(2);
  setHidden(false);
  await vi.advanceTimersByTimeAsync(0);
  expect(read).toHaveBeenCalledTimes(3);
  // The count starts over at the return: the unchanged return read gives 2x (not the earlier 4x).
  await vi.advanceTimersByTimeAsync(2 * BASE - 1);
  expect(read).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(1);
  expect(read).toHaveBeenCalledTimes(4);
});

it("backs off while nothing changes and returns to the base gap after a change", async () => {
  let changed = false;
  const read = vi.fn(async () => changed);
  start(read);
  await vi.advanceTimersByTimeAsync(BASE);            // 1st read, quiet -> next gap 2x
  expect(read).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2 * BASE - 1);
  expect(read).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(1);
  expect(read).toHaveBeenCalledTimes(2);              // quiet again -> 4x
  changed = true;
  await vi.advanceTimersByTimeAsync(4 * BASE);
  expect(read).toHaveBeenCalledTimes(3);              // changed -> base gap
  await vi.advanceTimersByTimeAsync(BASE);
  expect(read).toHaveBeenCalledTimes(4);
});

it("requests per hour of a visible, unchanged tab are far fewer than one per minute", async () => {
  const read = vi.fn(async () => false);
  start(read);
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  // 1, 2, 4 minutes, then every 5: 1+2+4=7 min, then (60-7)/5 = 10 more.
  expect(read.mock.calls.length).toBeLessThanOrEqual(13);
  expect(read.mock.calls.length).toBeGreaterThanOrEqual(11);
});

it("treats a failed read as a change and keeps polling", async () => {
  const read = vi.fn(async () => { throw new Error("offline"); });
  start(read);
  await vi.advanceTimersByTimeAsync(3 * BASE);
  expect(read).toHaveBeenCalledTimes(3);
});

it("calls onHide when hidden and ignores an answer that arrives after the hide", async () => {
  let release: (v: boolean) => void = () => {};
  const read = vi.fn(() => new Promise<boolean>((done) => { release = done; }));
  const onHide = vi.fn();
  start(read, onHide);
  await vi.advanceTimersByTimeAsync(BASE);
  setHidden(true);
  expect(onHide).toHaveBeenCalledTimes(1);
  release(true);
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(read).toHaveBeenCalledTimes(1);
});

it("refresh reads now and resets the gap; stop removes timers and listener", async () => {
  const read = vi.fn(async () => false);
  start(read);
  await vi.advanceTimersByTimeAsync(BASE);
  await vi.advanceTimersByTimeAsync(2 * BASE);
  poll!.refresh();
  await vi.advanceTimersByTimeAsync(0);
  expect(read).toHaveBeenCalledTimes(3);
  await vi.advanceTimersByTimeAsync(2 * BASE);
  expect(read).toHaveBeenCalledTimes(4);
  poll!.stop();
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  setHidden(false);
  expect(read).toHaveBeenCalledTimes(4);
});
