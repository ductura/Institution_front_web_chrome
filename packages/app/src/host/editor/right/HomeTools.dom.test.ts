// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { reviewDocOf, type BlockInput, type ReviewDoc } from "../../../../../../src/components/editor/review/model";
import { HOME_STEPS, homeToolsAtOnce } from "./home-tools";
import { HomeTools } from "./HomeTools";
import { pregledHr as t } from "./messages.hr";
import { chapterScope, WHOLE, type PregledScope } from "./pregled-model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/**
 * PERF-7-ISPRAVAK R01–R08: the first screen of Pregled never shows the counts of another chapter or another work, never
 * says "nothing found" or ✓ before the read is done, and keeps the last counts while the student types in the same place.
 * Invented text only.
 */
const REST_MS = 500;
const TOOLS = ["ponavljanja", "dosljednost", "brojke", "navodi"] as const;

const FINDINGS: BlockInput[] = [
  { kind: "paragraph", text: "Rad počinje ovdje. Rad počinje opet. Rad počinje treći put. U 2019. bilo je 45 % ispitanika." },
  { kind: "paragraph", text: "E-mail i email su dva oblika. Uzorak je uzorak, a uzorak je mali. Uzorak se ponavlja u uzorku." },
];
const OTHER_FINDINGS: BlockInput[] = [
  { kind: "paragraph", text: "Skupina čita. Skupina piše. Skupina broji. Skupina zna. U 2020. bilo je 12 % odgovora." },
  { kind: "paragraph", text: "Zatim je u 2021. bilo 30 % odgovora, a u 2022. njih 40 %." },
];
const NOTHING: BlockInput[] = [{ kind: "paragraph", text: "Kraj je kratak." }];
const heading = (text: string, id: string): BlockInput => ({ kind: "heading", level: 1, text, id });

/** Chapter 1 with findings, chapter 2 with none. */
const AB = reviewDocOf([heading("Uvod", "h1"), ...FINDINGS, heading("Kraj", "h2"), ...NOTHING]);
/** Another work: chapter 1 finds other things. */
const OTHER = reviewDocOf([heading("Početak", "o1"), ...OTHER_FINDINGS, heading("Kraj", "o2"), ...NOTHING]);
/** Both chapters find something, so the whole work counts more than a chapter. */
const BOTH = reviewDocOf([heading("Uvod", "h1"), ...FINDINGS, heading("Kraj", "h2"), ...OTHER_FINDINGS]);
const at = (doc: ReviewDoc, chapter: number) => doc.chapters[chapter]!.pos + 1;

type Snap = { rows: string; neutral: boolean; none: boolean; busy: boolean };
/** The rows as the screen shows them for a read of `doc` in `scope`, sorted by tool. */
function rowsOf(doc: ReviewDoc, scope: PregledScope): string {
  return homeToolsAtOnce(HOME_STEPS, doc, scope).map(([id, n]) => `${id}:${n > 0 ? n : t.homeOkState}`).sort().join(",");
}

describe("PERF-7-ISPRAVAK the first screen of Pregled shows only counts of the place it names", () => {
  let host: HTMLDivElement;
  let root: Root | undefined;
  let log: Snap[];
  beforeEach(() => { vi.useFakeTimers(); host = document.createElement("div"); log = []; });
  afterEach(() => { act(() => root?.unmount()); root = undefined; vi.useRealTimers(); });

  function snap(): Snap {
    const cell = (id: string) => host.querySelector(`[data-home-tool="${id}"] i`)?.textContent ?? "";
    const rows = TOOLS.map((id) => `${id}:${cell(id)}`).sort().join(",");
    const text = host.textContent ?? "";
    const none = text.includes(t.homeNone);
    return { rows, none, neutral: !none && !text.includes("✓") && TOOLS.every((id) => cell(id) === ""), busy: host.querySelector("[aria-busy=\"true\"]") !== null };
  }
  const step = (run: () => void) => { act(run); log.push(snap()); };
  const show = (doc: ReviewDoc, from: number, wholeWork = false, documentId = "rad-1") => step(() => {
    root ??= createRoot(host);
    root.render(h(HomeTools, { doc, from, wholeWork, documentId, restMs: REST_MS, onOpen: () => {} }));
  });
  const tick = () => step(() => { vi.advanceTimersToNextTimer(); });
  const drain = () => { while (vi.getTimerCount() > 0) tick(); };
  /** Every snapshot from `index` on is neutral or shows exactly one of `allowed`. */
  const onlyNeutralOr = (index: number, ...allowed: string[]) =>
    expect(log.slice(index).filter((s) => !s.neutral && !allowed.includes(s.rows))).toEqual([]);

  it("the documents of the tests find what they should", () => {
    expect(rowsOf(AB, chapterScope(0))).not.toEqual(rowsOf(AB, chapterScope(1)));
    expect(homeToolsAtOnce(HOME_STEPS, AB, chapterScope(1)).every(([, n]) => n === 0)).toBe(true);
    expect(rowsOf(OTHER, chapterScope(0))).not.toEqual(rowsOf(AB, chapterScope(0)));
    expect(rowsOf(BOTH, WHOLE)).not.toEqual(rowsOf(BOTH, chapterScope(0)));
  });

  it("R01 moving from a chapter with findings to one without never shows the counts of the first", () => {
    show(AB, at(AB, 0));
    expect(log.at(-1)!.rows).toBe(rowsOf(AB, chapterScope(0)));
    const moved = log.length;
    show(AB, at(AB, 1));
    drain();
    onlyNeutralOr(moved, rowsOf(AB, chapterScope(1)));
    expect(log[moved]!.neutral).toBe(true);
    expect(log.at(-1)).toMatchObject({ rows: rowsOf(AB, chapterScope(1)), none: true, busy: false });
  });

  it("R02 whole work → chapter → whole work before the read ends comes back to the whole work, never the chapter's counts shown as the work's", () => {
    show(BOTH, at(BOTH, 0), true);
    const whole = rowsOf(BOTH, WHOLE);
    expect(log.at(-1)!.rows).toBe(whole);
    const moved = log.length;
    show(BOTH, at(BOTH, 0), false);
    expect(log.at(-1)!.neutral).toBe(true);
    show(BOTH, at(BOTH, 0), true);
    drain();
    onlyNeutralOr(moved + 1, whole);
    expect(log.at(-1)).toMatchObject({ rows: whole, busy: false });
  });

  it("R03 another work with the same chapter index never shows the counts of the first work", () => {
    show(AB, at(AB, 0), false, "rad-a");
    const moved = log.length;
    show(OTHER, at(OTHER, 0), false, "rad-b");
    step(() => { vi.advanceTimersByTime(REST_MS - 1); });
    drain();
    onlyNeutralOr(moved, rowsOf(OTHER, chapterScope(0)));
    expect(log[moved]!.neutral).toBe(true);
    expect(log.at(-1)).toMatchObject({ rows: rowsOf(OTHER, chapterScope(0)), busy: false });
  });

  it("R04 typing fast in the same chapter keeps the last counts, busy, until the read of the last text is done", () => {
    const typed = [1, 2, 3].map((n) => reviewDocOf([heading("Uvod", "h1"), ...FINDINGS, { kind: "paragraph", text: "Novi tekst ".repeat(n) }, heading("Kraj", "h2"), ...NOTHING]));
    show(AB, at(AB, 0));
    const first = rowsOf(AB, chapterScope(0));
    const moved = log.length;
    for (const doc of typed) { show(doc, at(doc, 0)); step(() => { vi.advanceTimersByTime(100); }); }
    const typing = log.slice(moved);
    expect(typing.every((s) => s.rows === first && !s.neutral && s.busy)).toBe(true);
    drain();
    expect(log.slice(moved).every((s) => !s.neutral)).toBe(true);
    expect(log.at(-1)).toMatchObject({ rows: rowsOf(typed[2]!, chapterScope(0)), busy: false });
    expect(log.slice(moved, -1).every((s) => s.busy)).toBe(true);
  });

  it("R04b after a cursor-only move, typing there keeps the counts of that place", () => {
    show(AB, at(AB, 0));
    show(AB, at(AB, 1));
    drain();
    const there = rowsOf(AB, chapterScope(1));
    const typed = [1, 2, 3].map((n) => reviewDocOf([heading("Uvod", "h1"), ...FINDINGS, heading("Kraj", "h2"), ...NOTHING, { kind: "paragraph", text: "Novi tekst ".repeat(n) }]));
    const moved = log.length;
    for (const doc of typed) { show(doc, at(doc, 1)); step(() => { vi.advanceTimersByTime(100); }); }
    expect(log.slice(moved).filter((s) => s.rows !== there || s.neutral || !s.busy)).toEqual([]);
    drain();
    expect(log.slice(moved).every((s) => !s.neutral)).toBe(true);
    expect(log.at(-1)).toMatchObject({ rows: rowsOf(typed[2]!, chapterScope(1)), busy: false });
  });

  it("R05 an edit after the first step of a read shows no mix of two reads and stays busy until the last one is done", () => {
    const edit1 = reviewDocOf([heading("Uvod", "h1"), ...FINDINGS, ...OTHER_FINDINGS, heading("Kraj", "h2"), ...NOTHING]);
    const edit2 = reviewDocOf([heading("Uvod", "h1"), ...OTHER_FINDINGS, heading("Kraj", "h2"), ...NOTHING]);
    show(AB, at(AB, 0));
    const moved = log.length;
    show(edit1, at(edit1, 0));
    step(() => { vi.advanceTimersByTime(REST_MS); });
    tick();
    show(edit2, at(edit2, 0));
    drain();
    const reads = [AB, edit1, edit2].map((doc) => rowsOf(doc, chapterScope(0)));
    expect(log.slice(moved).filter((s) => s.neutral || !reads.includes(s.rows))).toEqual([]);
    expect(log.slice(moved, -1).every((s) => s.busy)).toBe(true);
    expect(log.at(-1)).toMatchObject({ rows: reads[2], busy: false });
  });

  it("R06 a heading inserted before the chosen chapter never shows the counts of the chapter that took its index", () => {
    show(AB, at(AB, 1));
    const inserted = reviewDocOf([heading("Uvod", "h1"), ...FINDINGS, heading("Novo", "h3"), ...OTHER_FINDINGS, heading("Kraj", "h2"), ...NOTHING]);
    const moved = log.length;
    show(inserted, at(inserted, 2));
    drain();
    onlyNeutralOr(moved, rowsOf(AB, chapterScope(1)), rowsOf(inserted, chapterScope(2)));
    expect(log.slice(moved).some((s) => s.rows === rowsOf(AB, chapterScope(2)) && !s.neutral && rowsOf(AB, chapterScope(2)) !== rowsOf(inserted, chapterScope(2)))).toBe(false);
    expect(log.at(-1)).toMatchObject({ rows: rowsOf(inserted, chapterScope(2)), busy: false });
  });

  it("R07 unmounting in the middle of a read leaves no work scheduled", () => {
    show(AB, at(AB, 0));
    show(AB, at(AB, 1));
    tick();
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    act(() => root?.unmount());
    root = undefined;
    expect(vi.getTimerCount()).toBe(0);
    show(AB, at(AB, 0));
    show(OTHER, at(OTHER, 0));
    act(() => root?.unmount());
    root = undefined;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("R08 with nothing found, \"nothing to look at\" and ✓ come only once the read is done", () => {
    show(AB, at(AB, 0));
    const moved = log.length;
    show(AB, at(AB, 1));
    const reading: Snap[] = [];
    while (vi.getTimerCount() > 0) { tick(); if (vi.getTimerCount() > 0) reading.push(log.at(-1)!); }
    expect([log[moved]!, ...reading].every((s) => s.neutral && !s.none && s.busy)).toBe(true);
    expect(log.at(-1)).toMatchObject({ none: true, busy: false });
  });
});
