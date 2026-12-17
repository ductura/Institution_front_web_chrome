// @vitest-environment jsdom
import { act, createElement as h, useState } from "react";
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
import type { Order, TaskRow } from "./model";

/**
 * POKRET-M02 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M02): views and order changed quickly,
 * 70 to 120 ms apart, end where the last choice says, and the list then is the one a clean load in the same state
 * shows, with no heading or row twice. The views are buttons with aria-pressed, not tabs (SegmentedControl), so the
 * keyboard reaches them with Tab and presses them with Enter or Space; arrows do not move between them, and the
 * scenario's arrow step has no control to apply to. Invented titles and courses only.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let roots: Root[] = [];
beforeEach(() => window.localStorage.clear());
afterEach(() => {
  act(() => roots.forEach((root) => root.unmount()));
  roots = [];
  document.body.innerHTML = "";
});

const NOW = Date.parse("2099-03-02T09:00:00.000Z");
const DAY = 86_400_000;
const task = (n: number, dueIn: number, course: string): TaskRow => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  title: `Izmišljeni zadatak ${n}`,
  course,
  kind: "zadatak",
  dueAt: new Date(NOW + dueIn).toISOString(),
  extended: false,
  originalDueAt: new Date(NOW + dueIn).toISOString(),
  typeLabel: "Zadatak",
  practice: false,
});
const ROWS = [
  task(1, -2 * DAY, "Izmišljeni kolegij A"), task(2, -1 * DAY, "Izmišljeni kolegij B"),
  task(3, 3 * DAY, "Izmišljeni kolegij A"), task(4, 9 * DAY, "Izmišljeni kolegij B"),
  task(5, 30 * DAY, "Izmišljeni kolegij A"), task(6, 40 * DAY, "Izmišljeni kolegij B"),
];

function Desk({ initial }: { initial: Order }) {
  const [order, setOrder] = useState<Order>(initial);
  return h(TasksDesk, { rows: ROWS, now: NOW, base: "/aplikacija" as never, order, onOrder: setOrder });
}

async function mount(initial: Order = "rok") {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => root.render(h(Desk, { initial })));
  return host;
}

const wait = (ms: number) => act(async () => { await new Promise((resolve) => setTimeout(resolve, ms)); });
const press = async (el: HTMLElement, gap: number) => {
  await act(async () => el.click());
  await wait(gap);
};
const view = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>('[role="group"] > button')].find((b) => b.textContent?.startsWith(label))!;
const orderToggle = (host: HTMLElement) => host.querySelector<HTMLButtonElement>('button[aria-controls="po-poredak"]')!;
const orderChoice = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>("#po-poredak button")].find((b) => b.textContent === label)!;

/** What the student sees of the list: the pressed view, the order, each group with its rows in order. */
function seen(host: HTMLElement) {
  return {
    view: host.querySelector('[role="group"] > button[aria-pressed="true"]')?.textContent,
    order: orderToggle(host).getAttribute("aria-label"),
    menuOpen: orderToggle(host).getAttribute("aria-expanded"),
    groups: [...host.querySelectorAll("details")].map((d) => ({
      heading: d.querySelector("h3")!.firstChild!.textContent,
      open: (d as HTMLDetailsElement).open,
      rows: [...d.querySelectorAll("li[data-kind]")].map((li) => li.getAttribute("data-slot") + ":" + li.querySelector("[id^=po-rok-]")?.id),
    })),
  };
}

it("M02: the last of quick view and order choices wins and the list equals a clean load in that state", async () => {
  const host = await mount();
  const gaps = [70, 95, 120, 80, 110, 75];
  await press(view(host, "Idućih 7 dana"), gaps[0]!);
  await press(view(host, "Rok prošao"), gaps[1]!);
  await press(view(host, "Sve"), gaps[2]!);
  await press(orderToggle(host), 0);
  await press(orderChoice(host, "Po kolegiju"), gaps[3]!);
  await press(orderToggle(host), 0);
  await press(orderChoice(host, "Po roku"), gaps[4]!);
  // The same again from the keyboard: the focused button is pressed with Enter (a native button's click).
  view(host, "Rok prošao").focus();
  await press(document.activeElement as HTMLElement, gaps[5]!);
  view(host, "Sve").focus();
  await press(document.activeElement as HTMLElement, gaps[0]!);

  const after = seen(host);
  expect(after.view).toMatch(/^Sve/);
  expect(after.order).toMatch(/Po roku$/);
  expect(after.menuOpen).toBe("false");
  const headings = after.groups.map((g) => g.heading);
  expect(new Set(headings).size).toBe(headings.length);
  const rows = after.groups.flatMap((g) => g.rows);
  expect(new Set(rows).size).toBe(rows.length);
  expect(rows).toHaveLength(ROWS.length);

  // A clean load with the stored view ("Sve") and the same order shows the same list.
  const clean = await mount();
  expect(seen(clean)).toEqual(after);

  // The order menu still opens and closes.
  await press(orderToggle(host), 0);
  expect(orderToggle(host).getAttribute("aria-expanded")).toBe("true");
  await press(orderToggle(host), 0);
  expect(orderToggle(host).getAttribute("aria-expanded")).toBe("false");
});

it("M02: a late group closed and opened again holds its rows once", async () => {
  const host = await mount();
  const late = [...host.querySelectorAll("details")].find((d) => d.querySelector("h3")?.textContent?.startsWith("Rok prošao"))!;
  const before = seen(host);
  await press(late.querySelector("summary")!, 80);
  expect(late.open).toBe(false);
  await press(late.querySelector("summary")!, 80);
  expect(late.open).toBe(true);
  expect(seen(host)).toEqual(before);
});
