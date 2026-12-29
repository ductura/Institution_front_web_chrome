// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import type { GridRow } from "./grid";
import { SessionReadings, sessionReadings, type Readings } from "./SessionReadings";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function row(label: string, steps: number[]): GridRow {
  return { chapter: { kind: "chapter", value: label, label, heading: label, steps, sessions: [], stretches: [], kept: null, begunBefore: null }, cells: [] };
}
const rows = [row("Uvod", [1, 2, 3, 5]), row("Kraj", [3]), row("Poslije", [5])];
const span = { number: 7, first: 2, last: 4 };
const citation = { sourceId: "a", blockId: null, paragraphId: null, locator: null, via: null, rq: null, beforeCount: 0, afterCount: 2 };
const events = [
  { number: 3, index: 1, added: true },
  { number: 4, index: 2, added: true },
  { number: 4, index: 3, added: false, citation },
  { number: 4, index: 3, added: false, citation: { ...citation, afterCount: 1 } },
  { number: 4, index: 4, added: false },
  { number: 8, index: 5, added: false },
];

it("counts a displayed change once per chapter and source action, inside the same inclusive range", () => {
  const view = sessionReadings(span, rows, events);
  expect(view.chapters.map(({ chapter, first, count }) => [chapter.label, first, count])).toEqual([["Uvod", 2, 2], ["Kraj", 3, 1]]);
  expect(view.sources).toEqual([
    { number: 4, kind: "added", first: 2, count: 1 },
    { number: 4, kind: "removed", first: 4, count: 1 },
    { number: 4, kind: "cited", first: 3, count: 1 },
  ]);
  expect(sessionReadings({ ...span, last: 2 }, rows, events).sources).toEqual(view.sources.slice(0, 1));
});

it("distinguishes gaps and reports, rejects an obsolete jump and discards data from another session", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const onOpen = vi.fn();
  let active = true;
  const scope: Readings = { current: () => active, events, record: {
    end: "complete", entries: [{ entry: "gap" }, { entry: "change", change: { stepsNotReceived: true } }],
  } };
  const render = (s = span) => act(() => root.render(h(SessionReadings, { scope, rows, span: s, onOpen })));
  try {
    render();
    const details = host.querySelector("details")!;
    expect(details.textContent).toBe("Sesija 7 po poglavljima i izvorima");
    act(() => { details.open = true; details.dispatchEvent(new Event("toggle")); });
    expect(details.textContent).toContain("Zapis ima prekid.");
    expect(details.textContent).toContain("Uređaj je prijavio");
    expect(details.textContent).toContain("završnom rasporedu");
    expect(details.textContent).toContain("različiti zbrojevi");
    const buttons = details.querySelectorAll("button");
    expect(buttons).toHaveLength(5);
    act(() => buttons[4]!.click());
    expect(onOpen).toHaveBeenCalledWith(buttons[4], 3);
    render({ number: 8, first: 5, last: 5 });
    expect(details.textContent).not.toContain("Izvor 4");
    expect(details.textContent).toContain("Izvor 8");
    render({ number: 9, first: 6, last: 6 });
    expect(details.textContent).toContain("nema zabilježene veze");
    expect(details.textContent).toContain("nisu zabilježena dodavanja");
    render();
    active = false;
    act(() => details.querySelector("button")!.click());
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(host.textContent).toBe("");
    active = true;
    render();
    expect(host.querySelector("details")).not.toBeNull();
    act(() => root.render(h(SessionReadings, { scope: { ...scope, record: { end: "stopped", entries: [] } }, rows, span, onOpen })));
    expect(host.textContent).toBe("");
  } finally { act(() => root.unmount()); }
});
