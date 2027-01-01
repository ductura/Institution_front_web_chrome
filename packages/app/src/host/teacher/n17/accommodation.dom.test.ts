// @vitest-environment jsdom
// F4-PM2-R08 (M2.9, D-50): N-17 shows the approved accommodation mark next to the student, the mark only and
// never a reason; marks that could not be read are said once, never shown as unmarked. Invented people only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { joinRows, type N17Card, type N17Port, type N17Row } from "./model";
import { n17Messages as text } from "./messages.hr";
import N17Overview from "./Overview";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DUE = "2026-12-15T22:59:00.000Z";
const row = (studentId: string, name: string, extra: Partial<N17Row> = {}): N17Row => ({
  studentId, name, group: null, submitted: false, requestedMinute: null, afterDeadline: false, evidenceRecord: null, ...extra,
});
const card = (rows: readonly N17Row[], extra: Partial<N17Card> = {}): N17Card => ({
  assignmentId: "a1", title: "Kućno kompostiranje", courseName: "Ogledni kolegij", dueAt: DUE, rows, ...extra,
});

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

async function show(cards: readonly N17Card[]): Promise<HTMLElement> {
  const port: N17Port = { read: async () => ({ kind: "ready", cards }) };
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(h(N17Overview, { port })); });
  return host;
}

describe("N-17 accommodation mark (F4-PM2-R08)", () => {
  it("joins the mark to its student and leaves it absent when the marks were not read", () => {
    const rows = [row("s1", "Ana Oglednić"), row("s2", "Iva Oglednić")];
    const [ana, iva] = joinRows(rows, { dueAt: DUE, works: null, submissions: null, extensions: null, accommodations: new Map([["s1", true], ["s2", false]]) }, 0);
    expect(ana!.accommodation).toBe(true);
    expect(iva!.accommodation).toBe(false);
    const unread = joinRows(rows, { dueAt: DUE, works: null, submissions: null, extensions: null, accommodations: null }, 0);
    expect(unread.every((r) => !("accommodation" in r))).toBe(true);
  });

  it("shows the mark only next to the marked student", async () => {
    const page = await show([card([row("s1", "Ana Oglednić", { accommodation: true }), row("s2", "Iva Oglednić", { accommodation: false })])]);
    const cells = [...page.querySelectorAll('[data-testid="n17-row-card"]')].map((card) => card.querySelector("div")!.firstElementChild!.textContent);
    expect(cells).toEqual([`Ana Oglednić ${text.accommodation}`, "Iva Oglednić"]);
    expect(page.textContent).not.toContain(text.accommodationsUnavailable);
  });

  it("says once that the marks are unavailable, and marks no one", async () => {
    const page = await show([card([row("s1", "Ana Oglednić"), row("s2", "Iva Oglednić")], { accommodationsUnavailable: true })]);
    expect(page.textContent!.split(text.accommodationsUnavailable).length - 1).toBe(1);
    expect(page.textContent).not.toContain(text.accommodation);
  });
});

it("counts each filter within the other selection and keeps an empty group until cleared", async () => {
  const page = await show([card([
    row("s1", "Ana Oglednić", { group: "A", phase: "writing" }),
    row("s2", "Iva Oglednić", { group: "B", submitted: true }),
  ])]);
  const selects = page.querySelectorAll<HTMLSelectElement>('[data-testid="n17-filters"] select');
  const change = (select: HTMLSelectElement, value: string) => act(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  change(selects[1]!, "A");
  expect(selects[0]!.textContent).toContain("Predano (0)");
  change(selects[0]!, "submitted");
  expect(selects[1]!.value).toBe("A");
  expect(selects[1]!.textContent).toContain("A (0)");
  expect(selects[1]!.textContent).toContain("B (1)");
  expect(page.textContent).toContain(text.filters.noMatch);
  act(() => [...page.querySelectorAll("button")].find(b => b.textContent === text.filters.clear)!.click());
  expect(page.querySelectorAll('[data-testid="n17-row-card"]')).toHaveLength(2);
});

it("counts submissions across assignments, keeps their denominator and distinguishes unavailable reads", async () => {
  const page = await show([
    card([row("s1", "Ana", { submitted: true }), row("s2", "Iva", { phase: "writing" })]),
    card([row("s1", "Ana", { phase: "notStarted" })], { assignmentId: "a2" }),
    card([], { assignmentId: "a3", courseName: "Drugi kolegij", rows: null }),
  ]);
  const line = page.querySelector('[data-testid="n17-submission-count"]')!;
  expect(line.textContent).toBe("Predano 1 od 3");
  expect(line.querySelectorAll("i")).toHaveLength(3);
  expect(page.textContent).toContain(text.missing);
  const state = page.querySelector<HTMLSelectElement>('[data-testid="n17-filters"] select')!;
  act(() => { state.value = "submitted"; state.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(line.textContent).toBe("Predano 1 od 3");
});

it("filters the list by the state of the record and reorders it by hand-in time", async () => {
  const page = await show([card([
    row("s1", "Ana Anić", { submitted: true, requestedMinute: "2026-11-05T20:14Z", evidenceRecord: "continuous" }),
    row("s2", "Iva Zec", { submitted: true, requestedMinute: "2026-11-04T08:00Z", evidenceRecord: "with_gaps" }),
  ])]);
  const select = (label: string) => [...page.querySelectorAll<HTMLSelectElement>('[data-testid="n17-filters"] select')]
    .find((s) => [...s.options].some((o) => o.textContent!.startsWith(label)))!;
  const change = (s: HTMLSelectElement, value: string) => act(() => {
    s.value = value;
    s.dispatchEvent(new Event("change", { bubbles: true }));
  });
  const names = () => [...page.querySelectorAll('[data-testid="n17-row-card"]')].map((c) => c.querySelector("div")!.firstElementChild!.textContent);
  expect(names()).toEqual(["Ana Anić", "Iva Zec"]);
  change(select(text.filters.bySurname), "submitted");
  expect(names()).toEqual(["Iva Zec", "Ana Anić"]);
  change(select(text.filters.allRecords), "with_gaps");
  expect(names()).toEqual(["Iva Zec"]);
  act(() => [...page.querySelectorAll("button")].find(b => b.textContent === text.filters.clear)!.click());
  expect(names()).toEqual(["Iva Zec", "Ana Anić"]);
});
