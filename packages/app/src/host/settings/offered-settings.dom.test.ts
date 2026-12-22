// @vitest-environment jsdom
// A choice in the profile that changes nothing is a broken promise. This test changes every control of "Zadani
// prikazi" and "Za nastavu", collects the keys they really save, and asks for a reader of each outside the settings.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it } from "vitest";

import type { PersonalSettingsPort } from "@/client/personal-settings";
import { createPersonalStore } from "./personal/store";
import { TeachingDefaultsSettings } from "./teaching/TeachingDefaultsSettings";
import { ViewDefaultsSettings } from "./views/ViewDefaultsSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOST = join(import.meta.dirname, "..");
/** Files that define the keys or draw the settings: naming a key there is not reading it. */
const NOT_READERS = /^settings\/|^shell\/start-page\.ts$/;

const sources = readdirSync(HOST, { recursive: true, encoding: "utf8" })
  .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
  .map((path) => ({ path: relative(HOST, join(HOST, path)), text: readFileSync(join(HOST, path), "utf8") }))
  .filter(({ path }) => !NOT_READERS.test(path));

/** Everything a file must hold to count as a reader. A new key on offer needs its line here, so its reader too. */
const READ_BY: Record<string, readonly RegExp[]> = {
  "view.start_page": [/values\.get\(START_PAGE_KEY\)/],
  "view.works_sort": [/useViewDefaults\(/, /\.worksSort\b/],
  "view.calendar": [/useViewDefaults\(/, /\.calendar\b/],
  "view.show_completed": [/useViewDefaults\(/, /\.showCompleted\b/],
  "teacher.default_deadline_days": [/function formPrefill\(/, /defaults\.deadlineDays\.value/],
  "teacher.default_deadline_hour": [/function formPrefill\(/, /defaults\.deadlineHour\.value/],
  "teacher.default_late": [/function formPrefill\(/, /defaults\.late\.value/],
};
function readersOf(key: string): string[] {
  const signs = READ_BY[key];
  return signs ? sources.filter(({ text }) => signs.every((sign) => sign.test(text))).map(({ path }) => path) : [];
}

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

/** Changes every control of the section once and gives the keys that were sent to the server. */
async function offeredKeys(section: "views" | "teaching"): Promise<string[]> {
  const sent = new Set<string>();
  const port: PersonalSettingsPort = {
    read: async () => ({ kind: "ready", values: [] }),
    save: async (changes) => { for (const { key } of changes) sent.add(key); return { kind: "refused" }; },
  };
  const store = createPersonalStore(port, { getItem: () => null, setItem: () => undefined }, { addEventListener: () => undefined, removeEventListener: () => undefined });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(section === "views" ? h(ViewDefaultsSettings, { role: "teacher", store }) : h(TeachingDefaultsSettings, { store })));
  await flush();
  const controls = [...host.querySelectorAll<HTMLSelectElement | HTMLInputElement>("select, input")];
  for (const control of controls) {
    await act(async () => {
      if (control instanceof HTMLInputElement) { control.click(); return; }
      control.value = [...control.options].find((o) => o.value !== control.value)!.value;
      control.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await flush();
  }
  expect(sent.size).toBe(controls.length);
  return [...sent].sort();
}

it("svaki prikazani ključ zadanih prikaza ima čitatelja", async () => {
  const keys = await offeredKeys("views");
  expect(keys.length).toBeGreaterThan(0);
  expect(keys.filter((key) => readersOf(key).length === 0)).toEqual([]);
});

it("svaki prikazani ključ za nastavu ima čitatelja, a obrazac zadatka uzima zadane vrijednosti", async () => {
  const keys = await offeredKeys("teaching");
  expect(keys.length).toBeGreaterThan(0);
  expect(keys.filter((key) => readersOf(key).length === 0)).toEqual([]);
  expect(sources.filter(({ text }) => /\bformPrefill\(/.test(text) && /useTeacherDefaults\(/.test(text) && !/function formPrefill\(/.test(text)).map(({ path }) => path))
    .toEqual(["teacher/assignment-form/AssignmentForm.tsx"]);
});
