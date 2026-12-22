// @vitest-environment jsdom
// POST-WEB-ZADANI-PRIKAZI-IZGLED in the browser: the four default views over a fake personal port, the role's own
// start pages, the institution's lock, a saved key that is not offered, keyboard order and axe.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import type { PersonalChange, PersonalSave, PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";
import { profileHr } from "../../../i18n/messages.hr";
import { createPersonalStore } from "../personal/store";
import { ViewDefaultsSettings } from "./ViewDefaultsSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const v = profileHr.views;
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
async function mount(port: PersonalSettingsPort, role: ShellRole | null) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const store = createPersonalStore(port, noStorage, quiet);
  act(() => root!.render(h(ViewDefaultsSettings, { role, store })));
  await flush();
}
const labelled = (label: string) => {
  const found = [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label));
  return found ? document.getElementById(found.htmlFor) : null;
};
const select = (label: string) => {
  const field = labelled(label);
  if (!(field instanceof HTMLSelectElement)) throw new Error(`no select ${label}`);
  return field;
};
const options = (label: string) => [...select(label).options].map((o) => o.value);
async function choose(field: HTMLSelectElement, value: string) {
  await act(async () => {
    field.value = value;
    field.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await flush();
}

it("student vidi samo svoje početne stranice i spremljene vrijednosti s poslužitelja", async () => {
  const { port } = fakePort([row("view.start_page", "kalendar"), row("view.works_sort", "naziv"), row("view.show_completed", false)], () => ({ kind: "failed" }));
  await mount(port, "student");
  expect(options(v.startPage)).toEqual(["pocetna", "radovi", "kalendar"]);
  expect(select(v.startPage).value).toBe("kalendar");
  expect(select(v.worksSort).value).toBe("naziv");
  expect(select(v.calendar).value).toBe("tjedan");
  expect((labelled(v.showCompleted) as HTMLInputElement).checked).toBe(false);
});

it("administrator nema izbor početne stranice", async () => {
  const { port } = fakePort([], () => ({ kind: "failed" }));
  await mount(port, "admin");
  expect(labelled(v.startPage)).toBeNull();
  expect(labelled(v.worksSort)).not.toBeNull();
});

it("ono što je ustanova zaključala vidi se, ali se ne mijenja", async () => {
  const { port } = fakePort([row("view.works_sort", "naziv", { locked: true })], () => ({ kind: "failed" }));
  await mount(port, "teacher");
  expect(select(v.worksSort).value).toBe("naziv");
  expect(select(v.worksSort).disabled).toBe(true);
  expect(select(v.calendar).disabled).toBe(false);
  expect(document.body.textContent).toContain(profileHr.region.locked);
});

it("broj redaka po stranici ne nudi se ni kad je spremljen: nijedan popis ga ne čita", async () => {
  const { port, sent } = fakePort([row("view.page_size", 50, { min: 20, max: 60 })], () => ({ kind: "failed" }));
  await mount(port, "teacher");
  expect(document.body.textContent).not.toContain("Redaka po stranici");
  expect(document.querySelectorAll("select, input")).toHaveLength(4);
  expect(sent).toEqual([]);
});

it("promjena se sprema na poslužitelju; odbijena ostavlja staru vrijednost i poruku", async () => {
  const { port, sent } = fakePort([], (changes) => changes[0]?.key === "view.calendar"
    ? { kind: "saved", values: [row("view.calendar", "mjesec")], changed: ["view.calendar"] }
    : { kind: "refused" });
  await mount(port, "teacher");
  await choose(select(v.calendar), "mjesec");
  expect(sent).toEqual([[{ key: "view.calendar", value: "mjesec" }]]);
  expect(select(v.calendar).value).toBe("mjesec");

  await choose(select(v.worksSort), "naziv");
  expect(sent[1]).toEqual([{ key: "view.works_sort", value: "naziv" }]);
  expect(select(v.worksSort).value).toBe("rok");
  expect(document.body.textContent).toContain(profileHr.region.failed);
});

it("redoslijed tipkovnicom i axe bez nalaza", async () => {
  const { port } = fakePort([], () => ({ kind: "failed" }));
  await mount(port, "student");
  const order = [...document.querySelectorAll<HTMLElement>("select, input")].map((el) => document.querySelector(`label[for="${el.id}"]`)?.textContent);
  expect(order).toEqual([v.startPage, v.worksSort, v.calendar, v.showCompleted]);
  const results = await axe.run(host!, { rules: { region: { enabled: false } } });
  expect(results.violations.map((x) => x.id)).toEqual([]);
}, 15_000);
