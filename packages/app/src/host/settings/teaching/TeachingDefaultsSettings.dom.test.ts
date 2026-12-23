// @vitest-environment jsdom
// POST-WEB-NASTAVNIK-ZADANO-IZGLED in the browser: the three teacher defaults over a fake personal port, a saved
// number of days outside the offered ones, saving and refusal, keyboard order and axe.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import type { PersonalChange, PersonalSave, PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import { profileHr } from "../../../i18n/messages.hr";
import { createPersonalStore } from "../personal/store";
import { daysText, TeachingDefaultsSettings } from "./TeachingDefaultsSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = profileHr.teaching;
const row = (key: string, value: PersonalSetting["value"], bound: PersonalSetting["bound"] = null): PersonalSetting =>
  ({ key, value, source: "personal", bound, updatedAt: null });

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
  act(() => root!.render(h(TeachingDefaultsSettings, { store })));
  await flush();
}
const select = (label: string) => {
  const found = [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label));
  const field = found ? document.getElementById(found.htmlFor) : null;
  if (!(field instanceof HTMLSelectElement)) throw new Error(`no select ${label}`);
  return field;
};
async function choose(field: HTMLSelectElement, value: string) {
  await act(async () => {
    field.value = value;
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await flush();
}

it("dani roka po hrvatski: dan iza 1 i 21, dana iza ostalih", () => {
  expect([1, 3, 7, 11, 21, 30].map((n) => daysText(n, "dan", "dana"))).toEqual(["1 dan", "3 dana", "7 dana", "11 dana", "21 dan", "30 dana"]);
});

it("bez odgovora poslužitelja pokazuje zadano: 7 dana, 23:00, ne primaju se", async () => {
  const { port } = fakePort([], () => ({ kind: "failed" }));
  await mount(port);
  expect(document.querySelector("h2, h3")?.textContent).toBe(t.heading);
  expect(select(t.deadlineDays).value).toBe("7");
  expect(select(t.deadlineHour).value).toBe("23");
  expect(select(t.deadlineHour).options).toHaveLength(24);
  expect(select(t.late).value).toBe("ne_prima");
});

it("početak pregleda i obavijest o predajama ne nude se ni kad su spremljeni: ništa ih ne čita", async () => {
  const { port, sent } = fakePort([row("teacher.review_start", "popis"), row("teacher.submission_notify", "sazetak")], () => ({ kind: "failed" }));
  await mount(port);
  expect(document.body.textContent).not.toContain("Pregled radova počinje");
  expect(document.body.textContent).not.toContain("Obavijest o predajama");
  expect(document.querySelectorAll("select, input")).toHaveLength(3);
  expect(sent).toEqual([]);
});

it("spremljeni broj dana izvan ponuđenih ostaje kao svoj izbor", async () => {
  const { port } = fakePort([row("teacher.default_deadline_days", 45), row("teacher.default_late", "prima_s_oznakom")], () => ({ kind: "failed" }));
  await mount(port);
  expect(select(t.deadlineDays).value).toBe("45");
  expect([...select(t.deadlineDays).options].map((o) => o.value)).toEqual(["1", "3", "7", "10", "14", "21", "30", "45"]);
  expect(select(t.deadlineDays).selectedOptions[0]?.textContent).toBe("45 dana");
  expect(select(t.late).value).toBe("prima_s_oznakom");
});

it("promjena se sprema na poslužitelju; odbijena ostavlja staru vrijednost i poruku", async () => {
  const { port, sent } = fakePort([], (changes) => changes[0]?.key === "teacher.default_deadline_hour"
    ? { kind: "saved", values: [row("teacher.default_deadline_hour", 12)], changed: ["teacher.default_deadline_hour"] }
    : { kind: "refused" });
  await mount(port);
  await choose(select(t.deadlineHour), "12");
  expect(sent).toEqual([[{ key: "teacher.default_deadline_hour", value: 12 }]]);
  expect(select(t.deadlineHour).value).toBe("12");

  await choose(select(t.late), "prima_s_oznakom");
  expect(sent[1]).toEqual([{ key: "teacher.default_late", value: "prima_s_oznakom" }]);
  expect(select(t.late).value).toBe("ne_prima");
  expect(document.body.textContent).toContain(profileHr.region.failed);
});

it("redoslijed tipkovnicom i axe bez nalaza", async () => {
  const { port } = fakePort([], () => ({ kind: "failed" }));
  await mount(port);
  const order = [...document.querySelectorAll<HTMLElement>("select, input")].map((el) => document.querySelector(`label[for="${el.id}"]`)?.textContent);
  expect(order).toEqual([t.deadlineDays, t.deadlineHour, t.late]);
  const results = await axe.run(host!, { rules: { region: { enabled: false } } });
  expect(results.violations.map((x) => x.id)).toEqual([]);
}, 15_000);
