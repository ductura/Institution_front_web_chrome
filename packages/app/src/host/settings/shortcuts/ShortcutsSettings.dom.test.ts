// @vitest-environment jsdom
// POST-WEB-PRECACI-IZGLED in the browser: the "Prečaci" section and the shell's shortcut list window over a fake
// personal port: saves, a refused save, locked keys, the dependent single key, the list's real state, the key that
// opens the window (and leaves it alone while another window is open), keyboard order and axe.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { PersonalChange, PersonalSave, PersonalSetting, PersonalSettingsPort } from "@/client/personal-settings";
import { profileHr } from "../../../i18n/messages.hr";
import { shellShortcutsHr } from "../../shell/shortcuts/messages.hr";
import { ShellShortcutListHost } from "../../shell/shortcuts/ShellShortcutListHost";
import { createPersonalStore, type PersonalStore } from "../personal/store";
import { ShortcutsSettings } from "./ShortcutsSettings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal dialogs: the shared Dialog only needs the open attribute to follow showModal and close.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const s = profileHr.shortcuts;
const row = (key: string, value: PersonalSetting["value"], bound: PersonalSetting["bound"] = null): PersonalSetting =>
  ({ key, value, source: "personal", bound, updatedAt: null });

function fakePort(values: PersonalSetting[], answer: (changes: readonly PersonalChange[]) => PersonalSave = () => ({ kind: "failed" })) {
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
beforeEach(() => {
  vi.stubGlobal("navigator", { userAgent: "Windows NT 10.0", platform: "Win32" });
});
afterEach(() => {
  act(() => root?.unmount()); host?.remove(); document.body.innerHTML = ""; root = null; host = null;
  vi.unstubAllGlobals();
});

const flush = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
async function mount(port: PersonalSettingsPort, what: "settings" | "host" = "settings"): Promise<PersonalStore> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const store = createPersonalStore(port, noStorage, quiet);
  act(() => root!.render(what === "settings" ? h(ShortcutsSettings, { store }) : h(ShellShortcutListHost, { store })));
  await flush();
  return store;
}
const labelled = (label: string) => {
  const found = [...document.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label));
  return found ? document.getElementById(found.htmlFor) : null;
};
const box = (label: string) => labelled(label) as HTMLInputElement;
const preset = () => labelled(s.preset) as HTMLSelectElement;
async function click(input: HTMLInputElement) { await act(async () => { input.click(); }); }
async function press(init: KeyboardEventInit) {
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init })); });
}
const dialogs = () => document.querySelectorAll("dialog[open]").length;

it("zadano: uključeni, standardni raspored, jedna tipka i popis sa stvarnim prečacima", async () => {
  await mount(fakePort([]).port);
  expect(box(s.enabled).checked).toBe(true);
  expect(preset().value).toBe("standardni");
  expect(box(s.singleKey).checked).toBe(true);
  expect(document.body.textContent).toContain(shellShortcutsHr.palette);
  expect(document.body.textContent).toContain("Ctrl+/ ili ?");
});

it("bez prepoznate platforme prikazuje obje oznake", async () => {
  vi.stubGlobal("navigator", { userAgent: "", platform: "" });
  await mount(fakePort([]).port);
  expect(document.body.textContent).toContain("Ctrl/⌘+/ ili ?");
});

it("isključeni prečaci: popis kaže da su isključeni, raspored i jedna tipka nisu ponuđeni", async () => {
  await mount(fakePort([row("shortcuts.enabled", false)]).port);
  expect(document.body.textContent).toContain(shellShortcutsHr.allOff);
  expect(preset().disabled).toBe(true);
  expect(box(s.singleKey).disabled).toBe(true);
});

it("zamjenski raspored nema jedne tipke i kaže zašto", async () => {
  await mount(fakePort([row("shortcuts.preset", "zamjenski")]).port);
  expect(box(s.singleKey).disabled).toBe(true);
  expect(box(s.singleKey).checked).toBe(false);
  expect(document.body.textContent).toContain(s.singleKeyNone);
  expect(document.body.textContent).toContain("Alt+H");
});

it("promjena se sprema; odbijena vraća staru vrijednost i poruku", async () => {
  const { port, sent } = fakePort([], (changes) => changes[0]?.key === "shortcuts.single_key"
    ? { kind: "saved", values: [row("shortcuts.single_key", false)], changed: ["shortcuts.single_key"] }
    : { kind: "refused" });
  await mount(port);
  await click(box(s.singleKey));
  expect(sent).toEqual([[{ key: "shortcuts.single_key", value: false }]]);
  expect(box(s.singleKey).checked).toBe(false);
  expect(document.body.textContent).toContain("Ctrl+/");
  expect(document.body.textContent).not.toContain("Ctrl+/ ili ?");

  await click(box(s.enabled));
  expect(sent[1]).toEqual([{ key: "shortcuts.enabled", value: false }]);
  expect(box(s.enabled).checked).toBe(true);
  expect(document.body.textContent).toContain(profileHr.region.failed);
});

it("ključ koji je ustanova zaključala ne mijenja se", async () => {
  await mount(fakePort([row("shortcuts.preset", "standardni", { locked: true })]).port);
  expect(preset().disabled).toBe(true);
  expect(document.body.textContent).toContain(profileHr.region.locked);
});

it("redoslijed tipkovnicom i axe bez nalaza", async () => {
  await mount(fakePort([]).port);
  const order = [...document.querySelectorAll<HTMLElement>("select, input")].map((el) => document.querySelector(`label[for="${el.id}"]`)?.textContent);
  expect(order).toEqual([s.enabled, s.preset, s.singleKey]);
  const results = await axe.run(host!, { rules: { region: { enabled: false } } });
  expect(results.violations.map((x) => x.id)).toEqual([]);
}, 15_000);

it("prozor ljuske: Ctrl+/ ga otvara i zatvara, isključen prečac ne", async () => {
  await mount(fakePort([]).port, "host");
  expect(dialogs()).toBe(0);
  await press({ key: "/", ctrlKey: true });
  expect(dialogs()).toBe(1);
  expect(document.body.textContent).toContain(shellShortcutsHr.list);
  await press({ key: "/", ctrlKey: true });
  expect(dialogs()).toBe(0);
});

it("prozor ljuske: zamjenski raspored otvara Alt+H, ne Ctrl+/", async () => {
  await mount(fakePort([row("shortcuts.preset", "zamjenski")]).port, "host");
  await press({ key: "/", ctrlKey: true });
  expect(dialogs()).toBe(0);
  await press({ key: "h", code: "KeyH", altKey: true });
  expect(dialogs()).toBe(1);
});

it("prozor ljuske: isključeni prečaci ništa ne otvaraju", async () => {
  await mount(fakePort([row("shortcuts.enabled", false)]).port, "host");
  await press({ key: "/", ctrlKey: true });
  await press({ key: "?" });
  expect(dialogs()).toBe(0);
});

it("prozor ljuske: dok je otvoren drugi prozor, prečac ga ne slaže preko njega", async () => {
  await mount(fakePort([]).port, "host");
  const bubble = document.createElement("div");
  bubble.setAttribute("role", "dialog");
  bubble.setAttribute("aria-modal", "true");
  document.body.append(bubble);
  // A guide bubble does not block the page: the list still opens.
  await press({ key: "/", ctrlKey: true });
  expect(dialogs()).toBe(1);
  await press({ key: "/", ctrlKey: true });
  const palette = document.createElement("dialog");
  palette.setAttribute("open", "");
  document.body.append(palette);
  await press({ key: "/", ctrlKey: true });
  expect(dialogs()).toBe(1);
});
