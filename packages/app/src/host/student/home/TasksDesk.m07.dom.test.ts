// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", () => ({ useDetails: () => ({ kind: "ready", instructions: "Probne upute.", words: null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { ReturnContext, useVisits } from "../../shared/return-state";
import { TasksDesk } from "./TasksDesk";
import type { TaskRow } from "./model";

/**
 * POKRET-M07 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M07; 01_POKRET_I_INTERAKCIJE.md, "otvori pa
 * se vrati bez traženja"): a row opened from the middle of the list is the row brought back on Back, at the same
 * height in the window even after the width changed, with its link focused. A row that is gone gives way to its
 * nearest neighbour without taking focus anywhere; a new session brings back nothing. Only the row's key and its
 * offset are kept, in memory, never in the address or in history. Invented titles and courses only.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = Date.parse("2099-03-02T09:00:00.000Z");
const DAY = 86_400_000;
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const task = (n: number): TaskRow => ({
  id: id(n), title: `Izmišljeni rad ${n}`, course: "Izmišljeni kolegij", kind: "rad",
  dueAt: new Date(NOW + (10 + n) * DAY).toISOString(), extended: false,
  originalDueAt: new Date(NOW + (10 + n) * DAY).toISOString(), typeLabel: "Zadatak", practice: false,
});
const ALL = Array.from({ length: 12 }, (_, i) => task(i + 1));

// Where each row stands in the window now; the test moves them as a narrower window would.
const tops = new Map<string, number>();
let scrollY = 0;
let summaryTop = 0;
// jsdom does not navigate; the route change is drawn by the test.
const stay = (event: Event) => event.preventDefault();
let root: Root | null = null;
let host: HTMLElement | null = null;
const url = location.href;
const scrollTo = vi.fn((options: ScrollToOptions) => { scrollY = options.top ?? 0; });

// The signed-in shell stays while the routes change under it; only the list comes and goes.
function Shell({ session, rows }: { session: object; rows: TaskRow[] | null }) {
  const visits = useVisits(session);
  return h(ReturnContext.Provider, { value: visits },
    rows === null ? null : h(TasksDesk, { rows, now: NOW, base: "/aplikacija" as never, order: "rok", onOrder: () => {} }));
}

async function draw(session: object, rows: TaskRow[] | null) {
  await act(async () => root!.render(h(Shell, { session, rows })));
}

const row = (n: number) => host!.querySelector<HTMLElement>(`[data-return-row="${id(n)}"]`)!;

beforeEach(() => {
  window.localStorage.clear();
  tops.clear();
  scrollY = 0;
  summaryTop = 0;
  document.addEventListener("click", stay);
  scrollTo.mockClear();
  vi.stubGlobal("scrollTo", scrollTo);
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const key = (this as HTMLElement).dataset?.returnRow;
    if (this.tagName === "SUMMARY") return { top: summaryTop } as DOMRect;
    return { top: key === undefined ? 0 : tops.get(key) ?? 0 } as DOMRect;
  });
  history.replaceState({ router: 1 }, "", "/aplikacija/student/moji-zadaci");
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host?.remove();
  root = host = null;
  document.removeEventListener("click", stay);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  history.replaceState(null, "", url);
});

const click = (el: Element, init: MouseEventInit = {}) =>
  act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init })); });

/** Opens row `n` from the list by its link and leaves for its work, as a click and a route change do. */
async function leaveFrom(session: object, n: number) {
  await draw(session, ALL);
  scrollY = 400;
  tops.set(id(n), 280);
  await click(row(n).querySelector("a[href]")!);
  const list = history.state;
  history.replaceState({ router: 2 }, "", "/aplikacija/student/radni-prostor/x");
  await draw(session, null);
  return () => history.replaceState(list, "", "/aplikacija/student/moji-zadaci");
}

it("M07: Back brings the same row to the same height in a narrower window, and focuses its link", async () => {
  const session = {};
  const back = await leaveFrom(session, 6);
  expect(JSON.stringify(history.state)).not.toContain(id(6));
  back();
  scrollY = 0;
  tops.set(id(6), 1500);
  await draw(session, ALL);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 1220, behavior: "instant" });
  expect(document.activeElement).toBe(row(6).querySelector("a[href]"));
  expect(row(6).hasAttribute("data-returned")).toBe(true);

  // Forward and Back once more without a click: the anchor served its one return, so only the place comes back.
  const again = history.state;
  history.replaceState({ router: 3 }, "", "/aplikacija/student/radni-prostor/x");
  await draw(session, null);
  (document.activeElement as HTMLElement | null)?.blur();
  history.replaceState(again, "", "/aplikacija/student/moji-zadaci");
  scrollY = 0;
  tops.set(id(6), 900);
  await draw(session, ALL);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 1220, behavior: "instant" });
  expect(document.activeElement).toBe(document.body);
});

it("M07: after the return the person scrolls on; Forward and Back bring back that place, not the row", async () => {
  const session = {};
  const back = await leaveFrom(session, 6);
  back();
  scrollY = 0;
  tops.set(id(6), 1500);
  await draw(session, ALL);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 1220, behavior: "instant" });
  (document.activeElement as HTMLElement | null)?.blur();
  // The person scrolls further down on their own, then leaves with the browser's Forward (no click on the page).
  window.dispatchEvent(new Event("wheel"));
  scrollY = 3100;
  window.dispatchEvent(new Event("scroll"));
  const list = history.state;
  history.replaceState({ router: 7 }, "", "/aplikacija/student/radni-prostor/x");
  await draw(session, null);
  history.replaceState(list, "", "/aplikacija/student/moji-zadaci");
  scrollY = 0;
  await draw(session, ALL);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 3100, behavior: "instant" });
  expect(document.activeElement).toBe(document.body);
});

it("M07: a row that is gone gives way to its nearest neighbour, and focus goes nowhere", async () => {
  const session = {};
  const back = await leaveFrom(session, 6);
  back();
  scrollY = 0;
  tops.set(id(7), 700);
  await draw(session, ALL.filter((r) => r.id !== id(6)));
  // The neighbour takes the left row's height (280), so the list does not jump.
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 420, behavior: "instant" });
  expect(document.activeElement).toBe(document.body);
  expect(host!.querySelector("[data-returned]")).toBeNull();
});

it("M07: a row folded away in its group is not focused", async () => {
  const session = {};
  const back = await leaveFrom(session, 6);
  back();
  await draw(session, ALL);
  (document.activeElement as HTMLElement | null)?.blur();
  const group = row(6).closest("details")!;
  await act(async () => { group.open = false; group.dispatchEvent(new Event("toggle")); });
  // The first return used up its anchor; the row is left again (as from a link the list still holds) before the fold is seen.
  await click(row(6).querySelector("a[href]")!);
  const list = history.state;
  history.replaceState({ router: 4 }, "", "/aplikacija/student/radni-prostor/x");
  await draw(session, null);
  history.replaceState(list, "", "/aplikacija/student/moji-zadaci");
  scrollY = 0;
  summaryTop = 900;
  tops.set(id(4), 500);
  await draw(session, ALL);
  expect(row(6).closest("details")!.open).toBe(false);
  expect(document.activeElement).toBe(document.body);
  // Its whole group is folded: the nearest row still shown (row 4, the last of the group above) stands where row 6 stood.
  expect(row(4).closest("details")).not.toBe(row(6).closest("details"));
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 220, behavior: "instant" });
});

it("M07: a click inside a row that leaves no page (or opens a new tab) sets no anchor; Back and Forward keep the scroll", async () => {
  const session = {};
  await draw(session, ALL);
  scrollY = 400;
  tops.set(id(3), 120);
  await click(row(3).querySelector("a[href]")!, { ctrlKey: true });
  await click(row(3).querySelector("span")!);
  scrollY = 2400;
  window.dispatchEvent(new Event("scroll"));
  const list = history.state;
  history.replaceState({ router: 5 }, "", "/aplikacija/student/radni-prostor/x");
  await draw(session, null);
  history.replaceState(list, "", "/aplikacija/student/moji-zadaci");
  scrollY = 0;
  await draw(session, ALL);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 2400, behavior: "instant" });
  expect(document.activeElement).toBe(document.body);
  expect(host!.querySelector("[data-returned]")).toBeNull();
});

it("M07: a plain click on the row's link after an earlier one replaces the anchor", async () => {
  const session = {};
  await draw(session, ALL);
  await click(row(3).querySelector("a[href]")!);
  tops.set(id(9), 300);
  await click(row(9).querySelector("a[href]")!);
  const list = history.state;
  history.replaceState({ router: 6 }, "", "/aplikacija/student/radni-prostor/x");
  await draw(session, null);
  history.replaceState(list, "", "/aplikacija/student/moji-zadaci");
  scrollY = 0;
  tops.set(id(9), 1000);
  await draw(session, ALL);
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 700, behavior: "instant" });
  expect(document.activeElement).toBe(row(9).querySelector("a[href]"));
});

it("M07: a new session brings back nothing of the previous person's list", async () => {
  const back = await leaveFrom({}, 6);
  back();
  scrollY = 0;
  await draw({}, ALL);
  expect(scrollTo).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(document.body);
  expect(host!.querySelector("[data-returned]")).toBeNull();
});
