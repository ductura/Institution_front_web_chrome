// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Probne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { TasksDesk } from "./TasksDesk";
import type { TaskRow } from "./model";

/**
 * POKRET-M03 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M03): the search finds "Čitanje izvora"
 * from "citanje", the counts follow the searched set, an empty result offers the existing way back, the first Escape
 * clears the query and keeps the focus in the field, and the view and order stay as the app's rules say.
 *
 * The desk's search is the medium field (SearchField without size "compact"), always open: there is no compact
 * field to close, so the scenario's second Escape changes nothing here and leaves the focus in the field.
 * Invented titles and courses only.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

const NOW = Date.parse("2099-03-02T09:00:00.000Z");
const DAY = 86_400_000;
const task = (n: number, title: string, dueIn: number): TaskRow => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  title,
  course: "Izmišljeni kolegij",
  kind: "zadatak",
  dueAt: new Date(NOW + dueIn).toISOString(),
  extended: false,
  originalDueAt: new Date(NOW + dueIn).toISOString(),
  typeLabel: "Zadatak",
  practice: false,
});
const ROWS = [
  task(1, "Čitanje izvora", 20 * DAY),
  task(2, "Izmišljeni esej", 3 * DAY),
  task(3, "Izmišljeni sažetak", -1 * DAY),
];

async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(h(TasksDesk, { rows: ROWS, now: NOW, base: "/aplikacija" as never, order: "rok", onOrder: vi.fn() })));
  return host;
}

const field = (host: HTMLElement) => host.querySelector<HTMLInputElement>("input[type=search]")!;
const search = (host: HTMLElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field(host), value);
  field(host).dispatchEvent(new Event("input", { bubbles: true }));
});
const escape = (host: HTMLElement) => act(() => {
  field(host).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
});
const button = (host: HTMLElement, text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(text));
const titles = (host: HTMLElement) => [...host.querySelectorAll("li[data-kind]")].map((li) => ROWS.find((r) => li.textContent?.includes(r.title))?.title);
const status = (host: HTMLElement) => host.querySelector('p[role="status"]')?.textContent;

it("M03: finds the title without its diacritics and counts only what the search found", async () => {
  const host = await mount();
  search(host, "citanje");
  expect(titles(host)).toEqual(["Čitanje izvora"]);
  expect(button(host, "Sve")!.textContent).toBe("Sve1");
  expect(button(host, "Idućih 7 dana")!.textContent).toBe("Idućih 7 dana0");
  expect(button(host, "Rok prošao")!.textContent).toBe("Rok prošao0");
});

it("M03: a query without results offers clearing it; the first Escape clears it, the second changes nothing", async () => {
  const host = await mount();
  field(host).focus();
  search(host, "nepostojeći upit");
  expect(titles(host)).toEqual([]);
  expect(status(host)).toBe("Nema zadataka koji odgovaraju pretrazi i odabranom prikazu.");
  expect(button(host, "Izbriši upit")).toBeDefined();
  escape(host);
  expect(field(host).value).toBe("");
  expect(document.activeElement).toBe(field(host));
  expect(titles(host)).toHaveLength(3);
  escape(host);
  expect(field(host).value).toBe("");
  expect(document.activeElement).toBe(field(host));
  expect(titles(host)).toHaveLength(3);
});

it("M03: with a view on, a match outside it is offered, and Escape keeps the view", async () => {
  const host = await mount();
  await act(async () => button(host, "Idućih 7 dana")!.click());
  field(host).focus();
  search(host, "citanje");
  expect(status(host)).toBe("Rezultati su izvan odabranog prikaza.");
  expect(button(host, "Prikaži rezultate (1)")).toBeDefined();
  escape(host);
  expect(field(host).value).toBe("");
  expect(host.querySelector('[role="group"] > button[aria-pressed="true"]')?.textContent).toMatch(/^Idućih 7 dana/);
  expect(titles(host)).toEqual(["Izmišljeni esej"]);
  // The existing way back of a query with no result at all: it clears the query and keeps the view.
  search(host, "nepostojeći upit");
  await act(async () => button(host, "Izbriši upit")!.click());
  expect(field(host).value).toBe("");
  expect(document.activeElement).toBe(field(host));
  expect(host.querySelector('[role="group"] > button[aria-pressed="true"]')?.textContent).toMatch(/^Idućih 7 dana/);
});
