// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { notePagePerson } from "../../../../../../src/client/page-person.ts";
import { Month, WeekStrip } from "./TaskViews";
import { PersonalPlan } from "./PersonalPlan";
import { installFakePlanServer } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import { button, clean, mountNode, NOW, press, task } from "./task-desk.test-support";
import { daysToFirstDeadline } from "./plan-progress";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./details", async (original) => ({ ...await original<object>(), useDetails: () => ({ kind: "ready", min: 900 }) }));

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function(this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function(this: HTMLDialogElement) { this.open = false; };
  localStorage.clear();
  installFakePlanServer();
});
afterEach(() => { clean(); vi.useRealTimers(); setPlanClient(null); notePagePerson(null); });

const row = task(1, "rad", 2, "Izvori", { words: 100 });
const dialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");
it.each(["week", "month"])("previews a deadline after 550ms, never on a scroll (%s)", async mode => {
  const pick = vi.fn();
  const props = { rows: [row], now: NOW, pick };
  const { host } = await mountNode(mode === "week" ? h(WeekStrip, props) : h(Month, props));
  const day = host.querySelector<HTMLButtonElement>('button[aria-label*="Izvori"]')!;
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const pointer = (name: string) => day.dispatchEvent(Object.assign(new MouseEvent(name, { bubbles: true }), { isPrimary: true }));
  act(() => { pointer("pointerdown"); pointer("pointermove"); vi.advanceTimersByTime(600); });
  expect(dialog()).toBeNull();
  act(() => { pointer("pointerdown"); vi.advanceTimersByTime(549); });
  expect(dialog()).toBeNull();
  act(() => { vi.advanceTimersByTime(1); });
  expect(dialog()?.textContent).toContain("Službeni rok, Izvori");
  act(() => {
    pointer("pointerup");
    day.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
  });
  expect(pick).not.toHaveBeenCalled();
  expect(day.getAttribute("aria-pressed")).toBe("false");
  await press(button(dialog()!, "Prikaži zadatke"));
  expect(dialog()).toBeNull();
  expect(day.getAttribute("aria-pressed")).toBe("true");
  act(() => { day.dispatchEvent(new KeyboardEvent("keydown", { key: "F10", shiftKey: true, bubbles: true })); });
  expect(dialog()?.textContent).toContain("Izvori");
});

it("uses the earlier valid deadline even if there is no official date", () => {
  const day = 86_400_000;
  expect(daysToFirstDeadline(day, 3 * day, 0)).toBe(1);
  expect(daysToFirstDeadline(4 * day, 2 * day, 0)).toBe(2);
  expect(daysToFirstDeadline(NaN, day, 0)).toBe(1);
});

it("measures today's words against the first count in the same browser and resets the next day", async () => {
  notePagePerson("a".repeat(64));
  const render = (words: number, now: number) => h(PersonalPlan, { row: { ...row, words }, now });
  const { host, again } = await mountNode(render(100, NOW));
  await press(button(host, "Moj plan"));
  await press(button(dialog()!, "Rokovi i cilj"));
  const input = dialog()!.querySelector<HTMLInputElement>('input[type="number"]')!;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "30");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await again(render(135, NOW));
  expect(dialog()?.textContent).toContain("Danas +35 / 30");
  expect(dialog()?.textContent).toContain("Cilj je ostvaren.");
  await again(render(140, NOW + 86_400_000));
  expect(dialog()?.textContent).toContain("Danas +0 / 30");
});

it("keeps a submitted task's private plan available without reopening assignment steps", async () => {
  notePagePerson("a".repeat(64));
  const { host } = await mountNode(h(PersonalPlan, { row: task(2, "predano", -1, "Predan rad"), now: NOW }));
  await press(button(host, "Moj plan"));
  expect(dialog()?.textContent).toContain("Predan rad");
  await press(button(dialog()!, "+ Dodaj privatni korak"));
  expect(dialog()?.querySelector('input[placeholder="Naziv koraka"]')).toBeTruthy();
  await press(button(dialog()!, "Gotovo"));
  expect(dialog()).toBeNull();
});

it("closes the plan from its backdrop but keeps it open after a drag from the form", async () => {
  notePagePerson("a".repeat(64));
  const { host } = await mountNode(h(PersonalPlan, { row, now: NOW }));
  await press(button(host, "Moj plan"));
  const modal = dialog()!;
  const clickOutside = (from: Element) => act(async () => {
    const event = { bubbles: true, clientX: 5, clientY: 5 };
    from.dispatchEvent(new MouseEvent("pointerdown", event));
    modal.dispatchEvent(new MouseEvent("click", event));
  });
  await clickOutside(button(modal, "Gotovo"));
  expect(dialog()).toBe(modal);
  await clickOutside(modal);
  expect(dialog()).toBeNull();
});
