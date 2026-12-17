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
 * POKRET-M01 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M01) on the desk itself: one started
 * work due in 51 days, two open tasks whose deadline has passed, two due in 7 (to the minute, the inclusive edge of
 * the week) and 11 days, and 14 later ones, with a fixed clock. All titles and courses are invented.
 *
 * The app has no lead card of its own above the list: every task, the nearest work included, is in exactly one group
 * (TasksDesk, "Every assignment ... belongs to exactly one group"). So the work due in 51 days is the 15th row of
 * "Kasnije", next to the 14 later tasks, where the prototype shows it apart and counts 14 there.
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
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const task = (n: number, kind: TaskRow["kind"], dueIn: number, title: string): TaskRow => ({
  id: id(n),
  title,
  course: `Izmišljeni kolegij ${n % 3}`,
  kind,
  dueAt: new Date(NOW + dueIn).toISOString(),
  extended: false,
  originalDueAt: new Date(NOW + dueIn).toISOString(),
  typeLabel: "Zadatak",
  practice: false,
});

function scenario(): TaskRow[] {
  return [
    task(1, "rad", 51 * DAY, "Izmišljeni vodeći rad"),
    task(2, "zadatak", -2 * DAY, "Izmišljeni zakašnjeli esej"),
    task(3, "zadatak", -5 * DAY, "Izmišljeni zakašnjeli sažetak"),
    task(4, "zadatak", 7 * DAY, "Izmišljeni esej za tjedan"),
    task(5, "zadatak", 11 * DAY, "Izmišljeni esej za jedanaest dana"),
    ...Array.from({ length: 14 }, (_, i) => task(6 + i, "zadatak", (20 + i) * DAY, `Izmišljeni kasniji zadatak ${i + 1}`)),
  ];
}

async function mount(rows: TaskRow[]) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(h(TasksDesk, { rows, now: NOW, base: "/aplikacija" as never, order: "rok", onOrder: vi.fn() })));
  return host;
}

const tab = (host: HTMLElement, label: string) =>
  [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(label))!;
const groupSizes = (host: HTMLElement) =>
  [...host.querySelectorAll("details")].map((d) => [d.querySelector("h3")!.firstChild!.textContent, d.querySelectorAll("li").length]);

it("M01: 19 unique rows, each once, in Rok prošao 2, Uskoro 2 and Kasnije 15", async () => {
  const host = await mount(scenario());
  const items = [...host.querySelectorAll("li[data-kind]")];
  expect(items).toHaveLength(19);
  expect(new Set(items.map((li) => li.textContent)).size).toBe(19);
  expect(host.querySelectorAll("[data-lead]")).toHaveLength(0);
  expect([...host.querySelectorAll("li")].filter((li) => li.textContent?.includes("Izmišljeni vodeći rad"))).toHaveLength(1);
  expect(groupSizes(host)).toEqual([["Rok prošao", 2], ["Uskoro", 2], ["Kasnije", 15]]);
});

it("M01: the views count Sve 19, Idućih 7 dana 1 (7 days inclusive), Rok prošao 2, Predano 0 and disabled", async () => {
  const host = await mount(scenario());
  expect(tab(host, "Sve").textContent).toBe("Sve19");
  expect(tab(host, "Idućih 7 dana").textContent).toBe("Idućih 7 dana1");
  expect(tab(host, "Rok prošao").textContent).toBe("Rok prošao2");
  expect(tab(host, "Predano").textContent).toBe("Predano0");
  expect(tab(host, "Predano").disabled).toBe(true);
  act(() => tab(host, "Idućih 7 dana").click());
  const week = [...host.querySelectorAll("li[data-kind]")];
  expect(week).toHaveLength(1);
  expect(week[0]!.textContent).toContain("Izmišljeni esej za tjedan");
});

it("M01: the same set read again keeps every row and group in place, so nothing enters twice", async () => {
  const host = await mount(scenario());
  const before = [...host.querySelectorAll("li[data-kind], details")];
  await act(async () => root?.render(h(TasksDesk, { rows: scenario(), now: NOW, base: "/aplikacija" as never, order: "rok", onOrder: vi.fn() })));
  const after = [...host.querySelectorAll("li[data-kind], details")];
  expect(after).toHaveLength(before.length);
  after.forEach((node, i) => expect(node).toBe(before[i]));
});
