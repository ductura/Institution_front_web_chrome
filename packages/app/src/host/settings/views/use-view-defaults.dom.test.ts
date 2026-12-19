// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import type { PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import { createPersonalStore } from "../personal/store";
import { useViewDefaults, type ViewDefaults } from "./use-view-defaults";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (key: string, value: PersonalSetting["value"], bound: PersonalSetting["bound"] = null): PersonalSetting => ({ key, value, source: "personal", bound, updatedAt: null });
const noStorage = { getItem: () => null, setItem: () => undefined };

let unmount: (() => void) | null = null;
afterEach(() => { unmount?.(); unmount = null; });

async function mount(values: PersonalSetting[], role: "student" | "teacher" | "admin") {
  const sent: unknown[] = [];
  const port: PersonalSettingsPort = {
    read: async () => ({ kind: "ready", values }),
    save: async (changes) => { sent.push(changes); return { kind: "refused" }; },
  };
  const seen: { now: ViewDefaults | null } = { now: null };
  function Probe() { seen.now = useViewDefaults(role, createStore); return null; }
  const createStore = createPersonalStore(port, noStorage, window);
  const root = createRoot(document.createElement("div"));
  await act(async () => root.render(h(Probe)));
  unmount = () => act(() => root.unmount());
  return { seen, sent };
}

it("gives the defaults when the server has nothing", async () => {
  const { seen } = await mount([], "student");
  expect(seen.now).toMatchObject({
    startPage: { effective: "pocetna", offered: ["pocetna", "radovi", "kalendar"] },
    pageSize: { effective: 25 }, worksSort: { effective: "rok" }, calendar: { effective: "tjedan" }, showCompleted: { value: true },
  });
});

it("takes the server's values and ignores one the role or the interface does not know", async () => {
  const { seen } = await mount([row("view.start_page", "radovi"), row("view.page_size", 40), row("view.works_sort", "naziv"), row("view.calendar", "godina"), row("view.show_completed", false)], "teacher");
  expect(seen.now).toMatchObject({ startPage: { effective: "radovi" }, pageSize: { effective: 40 }, worksSort: { effective: "naziv" }, calendar: { effective: "tjedan" }, showCompleted: { value: false } });
  const admin = await mount([row("view.start_page", "radovi"), row("view.page_size", 500)], "admin");
  expect(admin.seen.now).toMatchObject({ startPage: { effective: "pocetna", offered: ["pocetna"] }, pageSize: { effective: 25 } });
});

it("a refused save keeps the old value and reports the problem", async () => {
  const { seen, sent } = await mount([row("view.page_size", 30)], "student");
  await act(async () => { await seen.now!.pageSize.save(50); });
  expect(sent).toEqual([[{ key: "view.page_size", value: 50 }]]);
  expect(seen.now!.pageSize).toMatchObject({ effective: 30, problem: expect.anything() });
});
