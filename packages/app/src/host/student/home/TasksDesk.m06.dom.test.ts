// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Probne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { TasksDesk, weekSummary } from "./TasksDesk";
import { relativeDateTime } from "./format";
import { nextDeadline, type TaskRow } from "./model";

/**
 * POKRET-M06 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M06): where a row opens. A notice opens
 * the notice, a submitted work its receipt, an open task or a started work the workspace; every row's way there is a
 * plain link, so a middle click and Cmd or Ctrl with a click stay the browser's own (a new tab), never the app's.
 *
 * The desk draws no lead card (owner decision 17. 12., DIZ-POKRET-3: "Sljedeći rok" stays on top as the summary
 * line). With two started works of different deadlines, that line names the nearer one, and both stay rows of the
 * list. Invented titles and courses only.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
beforeEach(() => {
  window.localStorage.clear();
  push.mockReset();
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
});

const NOW = Date.parse("2099-03-02T09:00:00.000Z");
const DAY = 86_400_000;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const task = (n: number, kind: TaskRow["kind"], dueIn: number, title: string): TaskRow => ({
  id: id(n), title, course: "Izmišljeni kolegij", kind,
  dueAt: new Date(NOW + dueIn).toISOString(), extended: false,
  originalDueAt: new Date(NOW + dueIn).toISOString(), typeLabel: "Zadatak", practice: false,
});
const ROWS = [
  task(1, "obavijest", 30 * DAY, "Izmišljena obavijest"),
  task(2, "rad", 12 * DAY, "Izmišljeni kasniji rad"),
  task(3, "zadatak", 20 * DAY, "Izmišljeni zadatak"),
  task(4, "predano", -3 * DAY, "Izmišljeni predani rad"),
  task(5, "rad", 9 * DAY, "Izmišljeni bliži rad"),
];

async function mount() {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root?.render(h(TasksDesk, { rows: ROWS, now: NOW, base: "/aplikacija" as never, order: "rok", onOrder: vi.fn() })));
  return host;
}

const linkOf = (host: HTMLElement, title: string) =>
  [...host.querySelectorAll("li[data-kind]")].find((li) => li.textContent?.includes(title))!.querySelector<HTMLAnchorElement>("a[href]")!;

it("M06: a notice opens the notice, a submitted work its receipt, the others the workspace", async () => {
  const host = await mount();
  expect(linkOf(host, "Izmišljena obavijest").getAttribute("href")).toBe(`/aplikacija/student/zadatak/${id(1)}`);
  expect(linkOf(host, "Izmišljeni kasniji rad").getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${id(2)}`);
  expect(linkOf(host, "Izmišljeni zadatak").getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${id(3)}`);
  expect(linkOf(host, "Izmišljeni predani rad").getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${id(4)}/predaja/potvrda`);
});

it("M06: middle click and Cmd or Ctrl with a click stay the browser's own", async () => {
  const host = await mount();
  for (const title of ["Izmišljena obavijest", "Izmišljeni bliži rad", "Izmišljeni zadatak", "Izmišljeni predani rad"]) {
    const link = linkOf(host, title);
    for (const init of [{ button: 1 }, { ctrlKey: true }, { metaKey: true }] as MouseEventInit[]) {
      const event = new MouseEvent(init.button === 1 ? "auxclick" : "click", { bubbles: true, cancelable: true, ...init });
      act(() => { link.dispatchEvent(event); });
      expect(event.defaultPrevented).toBe(false);
    }
  }
  expect(push).not.toHaveBeenCalled();
});

it("M06: of two started works the nearer deadline is the summary's Sljedeći rok; both stay rows of the list", async () => {
  const host = await mount();
  const rows = [...host.querySelectorAll("li[data-kind=rad]")];
  expect(rows).toHaveLength(2);
  expect(host.querySelectorAll("[data-lead]")).toHaveLength(0);
  const late = [...host.querySelectorAll("details")].map((d) => d.querySelector("h3")?.firstChild?.textContent);
  expect(late).toEqual(["Uskoro", "Kasnije", "Predano"]);
  expect(nextDeadline(ROWS, NOW)?.id).toBe(id(5));
  expect(weekSummary(ROWS, NOW)).toContain(`Sljedeći rok je ${relativeDateTime(ROWS[4]!.dueAt, NOW)}.`);
  const uskoro = [...host.querySelectorAll("details")][0]!;
  expect(uskoro.querySelector("li[data-kind]")?.textContent).toContain("Izmišljeni bliži rad");
});
