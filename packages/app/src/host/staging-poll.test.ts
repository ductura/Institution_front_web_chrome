// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { backgroundPoll } from "@/client/staging-poll";

const dom = (globalThis as unknown as { jsdom: { reconfigure(options: { url: string }): void } }).jsdom;
const original = location.href;
let stop = () => {};
afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
  dom.reconfigure({ url: original });
});

function start(hidden = false) {
  vi.useFakeTimers();
  const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  const read = vi.fn();
  const pause = vi.fn();
  stop = backgroundPoll(read, 60_000, pause);
  return { read, pause, show(value: boolean) {
    visibility.mockReturnValue(!value);
    document.dispatchEvent(new Event("visibilitychange"));
  } };
}

it("stops idle staging reads and resumes once on input, then disposes listeners", () => {
  dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
  const { read, pause, show } = start();
  vi.advanceTimersByTime(60 * 60_000);
  expect(read).toHaveBeenCalledTimes(4);
  expect(pause).toHaveBeenCalledTimes(1);
  document.dispatchEvent(new Event("keydown"));
  document.dispatchEvent(new Event("input"));
  expect(read).toHaveBeenCalledTimes(5);
  vi.advanceTimersByTime(60_000);
  expect(read).toHaveBeenCalledTimes(6);
  stop();
  show(true);
  document.dispatchEvent(new Event("pointerdown"));
  vi.advanceTimersByTime(60_000);
  expect(read).toHaveBeenCalledTimes(6);
});

it("suppresses hidden reads from mount, resumes on return and extends on activity", () => {
  dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
  const { read, show } = start(true);
  vi.advanceTimersByTime(600_000);
  expect(read).not.toHaveBeenCalled();
  show(true);
  vi.advanceTimersByTime(240_000);
  document.dispatchEvent(new Event("touchstart"));
  vi.advanceTimersByTime(120_000);
  expect(read).toHaveBeenCalledTimes(7);
  show(false);
  document.dispatchEvent(new Event("pointermove"));
  vi.advanceTimersByTime(600_000);
  expect(read).toHaveBeenCalledTimes(7);
  show(true);
  expect(read).toHaveBeenCalledTimes(8);
});

it("retains the original interval off staging", () => {
  const { read } = start();
  vi.advanceTimersByTime(600_000);
  expect(read).toHaveBeenCalledTimes(10);
});

it("still pauses after five idle minutes when the wall clock moves backwards", () => {
  dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
  const { read, pause } = start();
  vi.advanceTimersByTime(60_000);
  vi.setSystemTime(Date.now() - 3_600_000);
  vi.advanceTimersByTime(600_000);
  expect(read).toHaveBeenCalledTimes(4);
  expect(pause).toHaveBeenCalledTimes(1);
});

it("invalidates old reads before resuming when input beats an overdue idle timer", () => {
  dom.reconfigure({ url: "https://ductura-staging.vercel.app" });
  const { read, pause } = start();
  const clock = vi.spyOn(performance, "now").mockReturnValue(301_000);
  document.dispatchEvent(new Event("keydown"));
  document.dispatchEvent(new Event("input"));
  clock.mockRestore();
  expect(pause).toHaveBeenCalledTimes(1);
  expect(read).toHaveBeenCalledTimes(1);
  expect(pause).toHaveBeenCalledBefore(read);
});
