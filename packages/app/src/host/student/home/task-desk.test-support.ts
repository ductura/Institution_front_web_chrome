// The page "Moji zadaci" in jsdom: one task with a day from now, the page itself and the few actions of a person on it.
// Titles and courses are invented. The mocks of the router and of the neighbours stay in each test file (vi.mock).
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";

import { Desk, type DeskProps } from "./TaskDesk";
import type { TaskRow } from "./model";

declare global { var IS_REACT_ACT_ENVIRONMENT: boolean | undefined; }
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

export const NOW = Date.parse("2099-03-02T09:00:00.000Z"); // a Monday
export const DAY = 86_400_000;
export const BASE = "/aplikacija" as const;
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const task = (n: number, kind: TaskRow["kind"], inDays: number, title: string, more: Partial<TaskRow> = {}): TaskRow => {
  const dueAt = new Date(NOW + inDays * DAY).toISOString();
  return { id: uuid(n), title, course: `Ogledni kolegij ${n % 3}`, kind, dueAt, extended: false, originalDueAt: dueAt, typeLabel: "Zadatak", practice: false, ...more };
};
export const NO_SKICE: DeskProps["skice"] = { items: [], problem: null, remove: async () => true };

let roots: Root[] = [];
/** Unmounts everything a test drew. */
export function clean(): void {
  act(() => roots.forEach((root) => root.unmount()));
  roots = [];
  document.body.innerHTML = "";
}
export async function mountNode(node: ReturnType<typeof h>) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(node));
  return { host, again: (next: ReturnType<typeof h>) => act(async () => root.render(next)) };
}
const node = (rows: readonly TaskRow[], more: Partial<DeskProps>) => h(Desk, { rows, now: NOW, base: BASE, skice: NO_SKICE, ...more });
export async function mountDesk(rows: readonly TaskRow[], more: Partial<DeskProps> = {}) {
  const { host, again } = await mountNode(node(rows, more));
  return { host, again: (next: readonly TaskRow[], with_: Partial<DeskProps> = more) => again(node(next, with_)) };
}

export const press = (el: Element) => act(async () => { (el as HTMLElement).click(); });
export const button = (host: ParentNode, name: string) =>
  [...host.querySelectorAll<HTMLElement>("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").startsWith(name))!;
export const rowsOf = (host: ParentNode) => [...host.querySelectorAll<HTMLLIElement>("li[data-kind]")];
export const titles = (host: ParentNode) => rowsOf(host).map((li) => li.querySelector("strong")!.textContent);
export const rowOf = (host: ParentNode, title: string) => rowsOf(host).find((li) => li.querySelector("strong")?.textContent === title)!.querySelector("button")!;
/** The headings of the list, each with the titles under it. */
export const groupsOf = (host: ParentNode) =>
  [...host.querySelectorAll("ul")].filter((ul) => ul.querySelector("li[data-kind]")).map((ul) => [ul.previousElementSibling!.textContent, titles(ul).length]);
export const panelOf = (host: ParentNode) => host.querySelector<HTMLElement>("#mz-zadatak");
export const tabsOf = (host: ParentNode) => [...host.querySelectorAll('[aria-label="Prikaz zadataka"] button')].map((b) => b.textContent);
export const tabOn = (host: ParentNode) => host.querySelector('[aria-label="Prikaz zadataka"] button[aria-pressed="true"]')?.textContent;
export const field = (host: ParentNode) => host.querySelector<HTMLInputElement>("input[type=search]")!;
export const type = (input: HTMLInputElement, value: string) => act(async () => {
  // As typing does, past the value React keeps, so React sees the change.
  if (input.type === "date") input.valueAsDate = value === "" ? null : new Date(value);
  else input.setRangeText(value, 0, input.value.length);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});
export const key = async (el: Element, name: string, init: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init });
  await act(async () => { el.dispatchEvent(event); });
  return event.defaultPrevented;
};
