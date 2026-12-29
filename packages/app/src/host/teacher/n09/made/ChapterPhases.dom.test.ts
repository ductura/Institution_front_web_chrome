// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ChapterPhases } from "./ChapterPhases";
import type { GridRow } from "./grid";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("opens only the selected run in the current chapter, without retaining a lookalike row's selection", () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const onOpen = vi.fn();
  const spans = [1, 2].map(number => ({ number, first: 2 * number - 1, last: 2 * number,
    startedAt: "2026-10-31T22:59:00Z", endedAt: "2026-11-01T00:01:00Z" }));
  const kinds = new Map([1, 2, 3, 4].map(step => [step, "type"] as const));
  const rows: GridRow[] = [[1, 3], [2, 4]].map((steps, i) => ({
    chapter: { kind: "chapter", label: "Naslov", heading: String(i), value: "c:" + i, steps,
      stretches: steps.map(first => ({ first, last: first, kind: "type" })), kept: null, sessions: [1, 2], begunBefore: null },
    cells: [],
  }));
  const show = (row: GridRow) => act(() => root.render(h(ChapterPhases, { rows, row, spans, kinds, onOpen })));
  try {
    show(rows[0]!);
    const select = host.querySelector("select")!;
    expect(Array.from(select.options, o => o.value)).toEqual(["1", "3"]);
    act(() => { select.value = "3"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Sesija 2.");
    const open = host.querySelector("button")!;
    open.click();
    expect(onOpen).toHaveBeenLastCalledWith(open, 3);
    show(rows[1]!);
    expect(select.value).toBe("2");
    expect(host.textContent).not.toMatch(/minuta|pisanje|planiranje/i);
    open.click();
    expect(onOpen).toHaveBeenLastCalledWith(open, 2);
    show({ ...rows[1]! });
    expect(host.childNodes).toHaveLength(0);
  } finally { act(() => root.unmount()); }
});

it("pages over verified phase starts, moves focus and opens exactly the marked change", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onOpen = vi.fn();
  const steps = Array.from({ length: 19 }, (_, i) => 2 * i + 1);
  const row: GridRow = { chapter: { kind: "chapter", label: "Naslov", heading: "h", value: "c:h", steps,
    stretches: steps.map(first => ({ first, last: first, kind: "type" })), kept: null, sessions: [1], begunBefore: null }, cells: [] };
  const shared: GridRow = { ...row, chapter: { ...row.chapter, value: "c:g", heading: "g", steps: [5] } };
  const kinds = new Map(steps.filter(n => n !== 3).map(n => [n, "type"] as const));
  const spans = [{ number: 1, first: 1, last: 37, startedAt: "2026-10-31T22:59:00Z", endedAt: "2026-11-01T00:01:00Z" }];
  const markers = () => [...host.querySelectorAll<HTMLButtonElement>("ol button")];
  const turn = (label: string) => act(() => [...host.querySelectorAll("button")].find(b => b.textContent === label)!.click());
  try {
    act(() => root.render(h(ChapterPhases, { rows: [row, shared], row, spans, kinds, onOpen })));
    expect(markers()).toHaveLength(8);
    expect(markers()[0]!.getAttribute("aria-current")).toBe("true");
    expect(markers()[1]!.getAttribute("aria-label")).toContain("Faza 2, promjena 7.");
    turn("Sljedeće faze");
    expect(document.activeElement).toBe(markers()[0]);
    expect(host.querySelector("select")!.value).toBe("21");
    turn("Sljedeće faze");
    expect(markers()).toHaveLength(1);
    expect(onOpen).not.toHaveBeenCalled();
    const last = markers()[0]!;
    expect(last.getAttribute("aria-label")).toContain("Faza 17, promjena 37.");
    act(() => last.click());
    expect(onOpen).toHaveBeenCalledWith(last, 37);
    turn("Prethodne faze");
    expect(document.activeElement).toBe(markers()[0]);
    const pick = host.querySelector("select")!;
    act(() => { pick.value = "7"; pick.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(markers()[1]!.getAttribute("aria-current")).toBe("true");
    expect(markers()[0]!.hasAttribute("aria-current")).toBe(false);
  } finally { act(() => root.unmount()); host.remove(); }
});
