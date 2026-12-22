// @vitest-environment jsdom
// POST-WEB-REGIJA in the browser: the four region choices over a fake personal port, the preview in them,
// keyboard order and axe.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import type { PersonalChange, PersonalSave, PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import { profileHr } from "../../../i18n/messages.hr";
import { createPersonalStore } from "../personal/store";
import { RegionSettings } from "./RegionSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const r = profileHr.region;
const row = (key: string, value: string): PersonalSetting => ({ key, value, source: "personal", bound: null, updatedAt: null });

function fakePort(values: PersonalSetting[], answer: (changes: readonly PersonalChange[]) => PersonalSave) {
  const sent: PersonalChange[][] = [];
  const port: PersonalSettingsPort = {
    read: async () => ({ kind: "ready", values }),
    save: async (changes) => { sent.push([...changes]); return answer(changes); },
  };
  return { port, sent };
}

const noStorage = { getItem: () => null, setItem: () => undefined };
const quiet = { addEventListener: () => undefined, removeEventListener: () => undefined };

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
async function mount(port: PersonalSettingsPort) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const store = createPersonalStore(port, noStorage, quiet);
  act(() => root!.render(h(RegionSettings, { store })));
  await flush();
}
const select = (label: string) => {
  const found = [...document.querySelectorAll("label")].find((l) => l.textContent === label);
  const field = found ? document.getElementById(found.htmlFor) : null;
  if (!(field instanceof HTMLSelectElement)) throw new Error(`no select ${label}`);
  return field;
};
const valueOf = (term: string) => {
  const dt = [...document.querySelectorAll("dt")].find((d) => d.textContent === term);
  return dt?.nextElementSibling?.textContent ?? "";
};

it("osobne vrijednosti s poslužitelja vrijede za izbor i za primjer roka", async () => {
  const { port } = fakePort([row("locale.time_zone", "Europe/Istanbul"), row("locale.date_format", "yyyy-mm-dd")], () => ({ kind: "failed" }));
  await mount(port);
  expect(select(r.timeZone).value).toBe("Europe/Istanbul");
  expect(select(r.dateFormat).value).toBe("yyyy-mm-dd");
  expect(select(r.timeFormat).value).toBe("24h");
  expect(select(r.weekStart).value).toBe("monday");
  expect(valueOf(r.preview.deadline)).toBe("2026-11-22 u 01:59 (Zagreb: 2026-11-21 u 23:59)");
});

it("promjena se sprema na poslužitelju; odbijena ostavlja staru vrijednost i poruku", async () => {
  const { port, sent } = fakePort([], (changes) => changes[0]?.value === "12h"
    ? { kind: "saved", values: [row("locale.time_format", "12h")], changed: ["locale.time_format"] }
    : { kind: "refused" });
  await mount(port);
  const clock = select(r.timeFormat);
  await act(async () => {
    clock.value = "12h";
    clock.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await flush();
  expect(sent).toEqual([[{ key: "locale.time_format", value: "12h" }]]);
  expect(select(r.timeFormat).value).toBe("12h");
  expect(valueOf(r.preview.deadline)).toBe("21.11.2026. u 11:59 poslije podne");

  const week = select(r.weekStart);
  await act(async () => {
    week.value = "sunday";
    week.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await flush();
  expect(select(r.weekStart).value).toBe("monday");
  expect(document.body.textContent).toContain(r.failed);
});

it("redoslijed tipkovnicom i axe bez nalaza", async () => {
  const { port } = fakePort([], () => ({ kind: "failed" }));
  await mount(port);
  const order = [...document.querySelectorAll<HTMLElement>("select, button")].map((el) => el.tagName === "SELECT"
    ? document.querySelector(`label[for="${el.id}"]`)?.textContent : el.textContent);
  expect(order).toEqual([profileHr.language.label, profileHr.language.save, r.timeZone, r.dateFormat, r.timeFormat, r.weekStart]);
  const results = await axe.run(host!, { rules: { region: { enabled: false } } });
  expect(results.violations.map((v) => v.id)).toEqual([]);
});
