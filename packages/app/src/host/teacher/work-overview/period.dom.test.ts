// @vitest-environment jsdom
// 3-R12: a period chosen on the chart narrows the figures, says which one it is and gives the whole work back with one button.
// Every figure is invented.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { FAKE_SUMMARY } from "../n10/fake-port";
import { keyMomentsOf } from "../n10/key-moments";
import Glimpse from "../n10/Glimpse";
import { glimpseMessages } from "../n10/glimpse.hr";
import Talk from "../work-origin/Talk";
import { originMessages } from "../work-origin/messages.hr";
import { sessionRows } from "../n06/timeline-model";
import { sessionsCount } from "../n10/model";
import { overviewMessages as m } from "./messages.hr";
import { inPeriod, PeriodContext, periodOf, type Period } from "./period";
import WorkOverview from "./WorkOverview";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const items = [...FAKE_SUMMARY.sessions.items, { from: "2026-12-01T09:00:00Z", to: "2026-12-01T09:40:00Z" }];
const work = { ...FAKE_SUMMARY, sessions: { ...FAKE_SUMMARY.sessions, count: items.length, items } };
const rows = sessionRows(items, []);
let host: HTMLElement, root: ReturnType<typeof createRoot>;

beforeEach(async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root.render(h(WorkOverview, { documentId: "izmisljeni-rad", summary: { kind: "ok", summary: work }, replayHref: null })); });
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const columns = () => [...host.querySelectorAll<HTMLButtonElement>('[role="group"] button')];
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);
const press = (b: Element) => act(async () => { b.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
const out = () => columns().map((c) => c.hasAttribute("data-out"));

it("takes two presses, says the period and gives the whole work back", async () => {
  expect(rows.length).toBeGreaterThan(2);
  await press(button(m.pickPeriod)!);
  expect(host.textContent).toContain(m.pickFirst);
  await press(columns()[1]!);
  expect(host.textContent).toContain(m.pickLast);
  await press(columns()[0]!);
  const label = periodOf(rows, 0, 1)!.label;
  expect(host.querySelector("[data-period] b")?.textContent).toBe(label);
  expect(out().filter(Boolean)).toHaveLength(rows.length - 2);
  expect(host.querySelector("header")?.textContent).toContain(sessionsCount(2));

  await press(button(m.wholeAgain)!);
  expect(host.querySelector("[data-period]")).toBeNull();
  expect(out()).not.toContain(true);
  expect(host.querySelector("header")?.textContent).toContain(sessionsCount(rows.length));
});

it("takes a mouse drawn across the columns, and not a finger that moved", async () => {
  const pointer = (column: number, type: string, pointerType: string) => act(async () => {
    columns()[column]!.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true }), { pointerType }));
  });
  await pointer(0, "pointerdown", "touch");
  await pointer(1, "pointerup", "touch");
  expect(host.querySelector("[data-period]")).toBeNull();
  await pointer(1, "pointerdown", "mouse");
  await pointer(2, "pointerup", "mouse");
  expect(host.querySelector("[data-period] b")?.textContent).toBe(periodOf(rows, 1, 2)!.label);
});

it("holds from the start of its first session to the start of the next one", () => {
  const period = periodOf(rows, 1, 1)!;
  expect(inPeriod(period, rows[1]!.from)).toBe(true);
  expect(inPeriod(period, rows[1]!.to)).toBe(true);
  expect(inPeriod(period, rows[0]!.to)).toBe(false);
  expect(inPeriod(period, rows[2]!.from)).toBe(false);
  expect(keyMomentsOf(work, null, period).map((moment) => moment.at).every((at) => inPeriod(period, at))).toBe(true);
  expect(keyMomentsOf(work, null, period).find((moment) => moment.kind === "start")).toMatchObject({ session: 2 });
});

it("lists beside the page only the places of the period, and no note", async () => {
  const period: Period = periodOf(rows, 1, 1)!;
  const moments = [
    { kind: "gap" as const, at: rows[0]!.from }, { kind: "gap" as const, at: rows[1]!.from },
    { kind: "note" as const, at: rows[1]!.from, id: "1", text: "izmišljena bilješka" },
  ];
  const box = document.body.appendChild(document.createElement("div"));
  const list = createRoot(box);
  await act(async () => { list.render(h(PeriodContext.Provider, { value: { period, choosePeriod: () => {} } },
    h(Talk, { moments, unlisted: { details: false, notes: false, smaller: null }, replayHref: null, versions: [] }))); });
  const rail = document.querySelector('[data-events]')!;
  expect(rail.getAttribute("data-events")).toBe("1");
  expect(rail.querySelector("h2")?.textContent).toBe(originMessages.places);
  expect(rail.textContent).not.toContain("izmišljena bilješka");
  act(() => list.unmount());
  box.remove();
});

it("calls the ends of a chosen period its own, not the first and last writing of the work", async () => {
  const summary = { ...FAKE_SUMMARY, sessions: { ...FAKE_SUMMARY.sessions, items } };
  const box = document.body.appendChild(document.createElement("div"));
  const root = createRoot(box);
  const draw = (period: Period | null) => act(async () => { root.render(h(PeriodContext.Provider, { value: { period, choosePeriod: () => {} } },
    h(Glimpse, { summary, details: null, replayHref: null }))); });
  await draw(null);
  expect(box.textContent).toContain(glimpseMessages.start);
  expect(box.textContent).not.toContain(glimpseMessages.periodStart);
  await draw(periodOf(rows, 1, 2));
  for (const words of [glimpseMessages.periodStart, glimpseMessages.periodEnd]) expect(box.textContent).toContain(words);
  for (const words of [glimpseMessages.start, glimpseMessages.end]) expect(box.textContent).not.toContain(words);
  act(() => root.unmount());
  box.remove();
});
