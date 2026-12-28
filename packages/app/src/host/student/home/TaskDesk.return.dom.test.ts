// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", async (original) => ({ ...await original<object>(), useDetails: () => ({ kind: "loading" }) }));
vi.mock("../read/paper", () => ({ paperReader: () => ({ text: async () => null, cover: async () => null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
import { ReturnContext, useVisits } from "../../shared/return-state";
import { Desk } from "./TaskDesk";
import { button, field, NO_SKICE, NOW, panelOf, press, rowOf, task, titles, type, uuid } from "./task-desk.test-support";
import type { TaskRow } from "./model";

/**
 * POKRET-M07 (ductura/.github docs/plan/globalne-animacije/04_PROVJERE.md, M07; 01_POKRET_I_INTERAKCIJE.md, "otvori pa
 * se vrati bez traženja"): the task opened from the list is the chosen one again on Back, at the same height in the
 * window even after the width changed, with its main link focused. A task that is gone gives way to its neighbour in
 * the list without taking the focus; a new session brings back nothing. Only keys and an offset are kept, in memory.
 */
const ALL = Array.from({ length: 12 }, (_, i) => task(i + 1, "rad", 11 + i, `Ogledni rad ${i + 1}`));
const title = (n: number) => `Ogledni rad ${n}`;

const tops = new Map<string, number>();
let scrollY = 0;
let narrow = false;
// jsdom does not navigate; the route change is drawn by the test.
const stay = (event: Event) => event.preventDefault();
let root: Root | null = null;
let host: HTMLElement;
const url = location.href;
const scrollTo = vi.fn((options: ScrollToOptions) => { scrollY = options.top ?? 0; });

// The signed-in shell stays while the routes change under it; only the page comes and goes.
function Shell({ session, rows }: { session: object; rows: TaskRow[] | null }) {
  const visits = useVisits(session);
  return h(ReturnContext.Provider, { value: visits }, rows === null ? null : h(Desk, { rows, now: NOW, base: "/aplikacija", skice: NO_SKICE }));
}
const draw = (session: object, rows: TaskRow[] | null) => act(async () => root!.render(h(Shell, { session, rows })));
const link = () => panelOf(host)!.querySelector<HTMLAnchorElement>('a[aria-label^="Nastavi pisati"]')!;
const chosen = () => panelOf(host)?.querySelector("h2")?.textContent;

beforeEach(() => {
  tops.clear();
  scrollY = 0;
  narrow = false;
  document.addEventListener("click", stay);
  scrollTo.mockClear();
  vi.stubGlobal("scrollTo", scrollTo);
  vi.stubGlobal("matchMedia", (query: string) => Object.assign(new EventTarget(), { matches: narrow && query === "(max-width: 899.98px)" }));
  Object.defineProperty(window, "scrollY", { configurable: true, get: () => scrollY });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return { top: tops.get((this as HTMLElement).dataset?.returnRow ?? "") ?? 0 } as DOMRect;
  });
  history.replaceState({ router: 1 }, "", "/aplikacija/student/moji-zadaci");
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  host.remove();
  root = null;
  document.removeEventListener("click", stay);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  history.replaceState(null, "", url);
});

/** Opens task `n` from the page and leaves for its work, as a click and a route change do; gives the way back. */
async function leaveFrom(session: object, n: number) {
  await draw(session, ALL);
  await press(rowOf(host, title(n)));
  scrollY = 400;
  tops.set(uuid(n), 280);
  await press(link());
  const list = history.state;
  history.replaceState({ router: 2 }, "", "/aplikacija/student/radni-prostor/x");
  await draw(session, null);
  return () => history.replaceState(list, "", "/aplikacija/student/moji-zadaci");
}

it.each([false, true])("Back brings the same task at the same height and focuses its link (phone: %s)", async (phone) => {
  narrow = phone;
  const session = {};
  const back = await leaveFrom(session, 6);
  expect(JSON.stringify(history.state)).not.toContain(uuid(6));
  back();
  scrollY = 0;
  tops.set(uuid(6), 1500);
  await draw(session, ALL);
  expect(chosen()).toBe(title(6));
  expect(scrollTo).toHaveBeenLastCalledWith({ top: 1220, behavior: "instant" });
  expect(panelOf(host)!.contains(document.activeElement)).toBe(true);
  expect(document.activeElement?.tagName).toBe("A");

  // The person scrolls on; Forward and Back without a click then bring that place, not the task.
  (document.activeElement as HTMLElement).blur();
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

it("a task that is gone leaves the page on the nearest deadline, with the focus nowhere", async () => {
  const session = {};
  const back = await leaveFrom(session, 6);
  back();
  await draw(session, ALL.filter((row) => row.id !== uuid(6)));
  expect(chosen()).toBe(title(1));
  expect(document.activeElement).toBe(document.body);
  expect(host.querySelector("[data-returned]")).toBeNull();
});

it("a click that leaves no page, or opens a new tab, sets no place to return to", async () => {
  const session = {};
  await draw(session, ALL);
  scrollY = 400;
  await act(async () => { link().dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true })); });
  await press(rowOf(host, title(3)));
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
  expect(host.querySelector("[data-returned]")).toBeNull();
});

it("the view and the query come back with the same visit; a new session brings back nothing", async () => {
  const session = {};
  await draw(session, ALL);
  await type(field(host), "rad 1");
  await press(button(host, "Predano"));
  await draw(session, null);
  await draw(session, ALL);
  expect(field(host).value).toBe("rad 1");
  expect(button(host, "Predano").getAttribute("aria-pressed")).toBe("true");
  await press(button(host, "Za predaju"));
  await press(rowOf(host, title(11)));
  await draw({}, null);
  scrollTo.mockClear();
  await draw({}, ALL);
  expect(field(host).value).toBe("");
  expect(titles(host)).toHaveLength(12);
  expect(chosen()).toBe(title(1));
  expect(scrollTo).not.toHaveBeenCalled();
});
