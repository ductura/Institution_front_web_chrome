// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PracticeTimer } from "./PracticeTimer";
import { practiceTimerMessages as t } from "./practice-timer.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const remaining = () => host.querySelector('[role="timer"]')!;
const status = () => host.querySelector('[role="status"]')!.textContent;
const duration = () => host.querySelector("select")!;
const button = (label: string) => [...host.querySelectorAll("button")].find(b => b.textContent === label)!;
const press = (label: string) => act(() => button(label).click());
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const choose = (minutes: number) => act(() => {
  duration().value = String(minutes);
  duration().dispatchEvent(new Event("change", { bubbles: true }));
});

beforeEach(() => {
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root.render(createElement(PracticeTimer)));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("asks about the selected moment, waits for a start and only announces expiry", () => {
  expect(host.textContent).toContain(t.question);
  expect([...duration().options].map(option => option.value)).toEqual(["1", "2", "3"]);
  expect(remaining().getAttribute("aria-live")).toBe("off");
  expect(remaining().getAttribute("aria-label")).toBe(t.remaining);
  expect(remaining().textContent).toBe("01:00");
  choose(3);
  advance(5000);
  expect(remaining().textContent).toBe("03:00");
  press(t.start);
  expect(duration().disabled).toBe(true);
  advance(179_000);
  expect(remaining().textContent).toBe("00:01");
  expect(status()).toBe("");
  advance(1000);
  expect(status()).toBe(t.finished);
  expect(remaining().textContent).toBe("00:00");
  expect(duration().disabled).toBe(false);
  expect(button(t.start).disabled).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
  press(t.reset);
  expect(status()).toBe("");
  expect(remaining().textContent).toBe("03:00");
});

it("preserves partial seconds across pauses, resets during a run and stops on dismissal", () => {
  const write = vi.spyOn(Storage.prototype, "setItem");
  const fetcher = vi.fn();
  vi.stubGlobal("fetch", fetcher);
  choose(2);
  press(t.start);
  advance(1750);
  press(t.pause);
  expect(vi.getTimerCount()).toBe(0);
  advance(5000);
  expect(remaining().textContent).toBe("01:59");
  press(t.resume);
  advance(250);
  expect(remaining().textContent).toBe("01:58");
  press(t.reset);
  advance(5000);
  expect(remaining().textContent).toBe("02:00");
  press(t.start);
  act(() => root.render(null));
  expect(vi.getTimerCount()).toBe(0);
  act(() => root.render(createElement(PracticeTimer)));
  expect(remaining().textContent).toBe("01:00");
  expect(write).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});

it("moves focus from Pause to Reset before expiry disables the focused button", () => {
  press(t.start);
  button(t.pause).focus();
  advance(59_750);
  expect(document.activeElement).toBe(button(t.pause));
  advance(250);
  expect(button(t.start).disabled).toBe(true);
  expect(document.activeElement).toBe(button(t.reset));
});

it("leaves focus in the practice text when time runs out", () => {
  const field = host.appendChild(document.createElement("textarea"));
  press(t.start);
  button(t.pause).focus();
  advance(59_750);
  field.focus();
  advance(250);
  expect(status()).toBe(t.finished);
  expect(document.activeElement).toBe(field);
});
