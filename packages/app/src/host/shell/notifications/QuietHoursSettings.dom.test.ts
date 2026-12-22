// @vitest-environment jsdom
// POST-WEB-TIHI-SATI-LOGIKA in the browser: the settings over a fake personal port, saving and refusal,
// the "running now" line, labels in keyboard order and axe.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { PersonalChange, PersonalSave, PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import { createPersonalStore } from "../../settings/personal/store";
import { NotificationSettingsForm } from "./NotificationSettingsForm";
import { quietText as t } from "./quiet-hours";
import { QuietHoursSettings } from "./QuietHoursSettings";
import { digestSettingsText } from "./text";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (key: string, value: PersonalSetting["value"]): PersonalSetting => ({ key, value, source: "personal", bound: null, updatedAt: null });

/** A server that keeps the values; `refuse` is the key it will not take. */
function fakePort(initial: PersonalSetting[] = [], refuse?: string) {
  const values = new Map(initial.map((s) => [s.key, s]));
  const sent: PersonalChange[] = [];
  const port: PersonalSettingsPort = {
    read: async () => ({ kind: "ready", values: values.size > 0 ? [...values.values()] : [row("notifications.quiet.enabled", false)] }),
    save: async (changes): Promise<PersonalSave> => {
      sent.push(...changes);
      if (changes.some((c) => c.key === refuse)) return { kind: "failed" };
      for (const c of changes) if (c.value !== null) values.set(c.key, row(c.key, c.value));
      return { kind: "saved", values: [...values.values()], changed: changes.map((c) => c.key) };
    },
  };
  return { port, sent };
}

const noStorage = { getItem: () => null, setItem: () => undefined };
const noEvents = { addEventListener: () => undefined, removeEventListener: () => undefined };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.replaceChildren(); vi.useRealTimers(); });

async function mount(port: PersonalSettingsPort) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const store = createPersonalStore(port, noStorage, noEvents);
  await act(async () => root!.render(h(QuietHoursSettings, { store })));
}
const field = (label: string) => {
  const found = [...document.querySelectorAll("label")].find((l) => l.textContent === label);
  const input = found ? document.getElementById(found.htmlFor) : null;
  if (!(input instanceof HTMLInputElement)) throw new Error(`no field ${label}`);
  return input;
};
/** Types and leaves the field, as a person does before pressing the button. */
async function type(input: HTMLInputElement, value: string) {
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => input.blur());
}
const click = (element: HTMLElement) => act(async () => element.click());
const submit = () => click(document.querySelector<HTMLButtonElement>('button[type="submit"]')!);
const alertText = () => document.querySelector('form > [role="alert"]')?.textContent;

it("saves only what changed, turning quiet hours on last", async () => {
  const { port, sent } = fakePort();
  await mount(port);
  expect([field(t.start).value, field(t.end).value, field(t.enabled).checked]).toEqual(["22:00", "07:00", false]);
  await click(field(t.enabled));
  await type(field(t.start), "23:30");
  await click(field(t.weekend));
  expect(sent).toEqual([]);
  await submit();
  expect(sent).toEqual([
    { key: "notifications.quiet.start_minute", value: 1410 },
    { key: "notifications.quiet.weekend", value: true },
    { key: "notifications.quiet.enabled", value: true },
  ]);
  expect(document.body.textContent).toContain(t.saved);
});

it("a refused value is not shown as saved and quiet hours stay off", async () => {
  const { port, sent } = fakePort([], "notifications.quiet.start_minute");
  await mount(port);
  await click(field(t.enabled));
  await type(field(t.start), "23:00");
  await submit();
  expect(alertText()).toBe(t.failed);
  expect(sent.map((c) => c.key)).toEqual(["notifications.quiet.start_minute"]);
  expect(field(t.start).value).toBe("23:00");
});

it("refuses an unreadable time and an empty period without sending", async () => {
  const { port, sent } = fakePort();
  await mount(port);
  await type(field(t.start), "25:00");
  await submit();
  expect(alertText()).toBe(t.badTime);
  await type(field(t.start), "07:00");
  await click(field(t.enabled));
  await submit();
  expect(alertText()).toBe(t.empty);
  expect(sent).toEqual([]);
});

it("says quiet hours are running and drops the line when they end", async () => {
  // Monday 06:59 in Zagreb.
  vi.useFakeTimers({ now: Date.parse("2026-12-14T05:59:00Z") });
  await mount(fakePort([row("notifications.quiet.enabled", true)]).port);
  expect(document.body.textContent).toContain(t.active);
  await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
  expect(document.body.textContent).not.toContain(t.active);
});

it("without an answer says so and reads again on request", async () => {
  let fail = true;
  const { port } = fakePort();
  await mount({ ...port, read: async () => (fail ? { kind: "unavailable" } : port.read()) });
  expect(document.querySelector('[role="status"]')?.textContent).toBe(t.unavailable);
  expect(document.querySelector("form")).toBeNull();
  fail = false;
  await click([...document.querySelectorAll("button")].find((b) => b.textContent === t.retry)!);
  expect(document.querySelector("form")).not.toBeNull();
});

it("every control is labelled, in keyboard order, and axe finds nothing", async () => {
  await mount(fakePort().port);
  const reachable = [...document.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input:not([tabindex='-1']), button")];
  expect(reachable.map((e) => (e instanceof HTMLButtonElement ? e.textContent : e.labels?.[0]?.textContent)))
    .toEqual([t.enabled, t.start, t.end, t.weekend, t.save]);
  const result = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
  expect(result.violations.map((v) => v.id)).toEqual([]);
});

it("sits in the notification settings beside the summary, over the same personal store", async () => {
  const { port, sent } = fakePort();
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const personal = createPersonalStore(port, noStorage, noEvents);
  await act(async () => root!.render(h(NotificationSettingsForm, { personal })));
  expect([...document.querySelectorAll("h3")].map((heading) => heading.textContent))
    .toEqual([digestSettingsText.heading, t.heading]);
  await click(field(t.enabled));
  await submit();
  expect(sent).toEqual([{ key: "notifications.quiet.enabled", value: true }]);
});
