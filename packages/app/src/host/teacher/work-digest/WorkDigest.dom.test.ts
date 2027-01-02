// @vitest-environment jsdom
// NTE-RS-1: "Sažetak rada na jednoj stranici" as the teacher meets it, over a stand-in port. Invented text and dates only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { indicatorNotes as meaning } from "../../shared/work-review/indicator-notes.hr";
import type { LiveTextDocument } from "../../../../../../src/components/teacher/comment-place";
import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import type { ContextRead, DocumentRead, WorkDigestPort } from "./port";
import { onJump } from "../n10/SummaryPage";
import { explanationId, studentLinks, teacherLinks } from "./links";
import WorkDigest from "./WorkDigest";
import { workDigestMessages as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOC = {
  schemaVersion: 1,
  nodes: [{ type: "paragraph", id: "22222222-2222-4222-8222-000000000001", children: [{ type: "text", text: "Jedna kratka ogledna rečenica.", marks: [] }] }],
} as unknown as LiveTextDocument;
const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 1, items: [{ from: "2026-11-02T09:00:00.000Z", to: "2026-11-02T09:45:00.000Z" }] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, listed: [], smallerCount: 0 },
  gaps: { evidenceKind: "observed", items: [] },
  recordState: "complete",
} as unknown as ProcessSummaryV1;
const CONTEXT: ContextRead = { range: { wordMin: 2, wordMax: 10 }, receipt: null };

function port(doc: Promise<DocumentRead>, context: Promise<ContextRead> = Promise.resolve(CONTEXT)): WorkDigestPort {
  return { document: vi.fn(() => doc), context: vi.fn(() => context) };
}

let host: HTMLDivElement;
let root: Root;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); });

async function show(p: WorkDigestPort) {
  await act(async () => { root.render(h(WorkDigest, { port: p, documentId: "rad-ogledni-a", summary: SUMMARY, details: { activeEditingMinutes: 45, keyEvents: [] } })); });
}
const rows = () => [...host.querySelectorAll("details li")].map((li) => li.textContent ?? "");

describe("WorkDigest (NTE-RS-1)", () => {
  it("shows the loading state until both reads answer, then five rows with value and explanation", async () => {
    let answer!: (r: DocumentRead) => void;
    const p = port(new Promise((resolve) => { answer = resolve; }));
    await show(p);
    expect(host.textContent).toContain(t.loading);
    expect(host.querySelector("[data-work-digest]")?.getAttribute("data-state")).toBe("loading");
    await act(async () => { answer({ kind: "ready", document: DOC }); });
    expect(p.document).toHaveBeenCalledWith("rad-ogledni-a");
    const list = rows();
    expect(list).toHaveLength(5);
    expect(list.map((r) => r.slice(0, 5))).toEqual(["Riječ", "Vrije", "Izvor", "Lekta", "Zapis"]);
    expect(list[0]).toContain("4 riječi");
    expect(list[0]).toContain("Zadatak traži 2 do 10 riječi.");
    expect(list[0]).toContain(t.words.explain);
    expect(list[1]).toContain("45 min");
    expect(list[1]).toContain(t.time.explain);
    expect(list[2]).toContain(t.sources.explain);
    expect(list[3]).toContain(t.lekta.explain);
    expect(list[4]).toContain(t.record.noReceipt);
    expect(list[4]).toContain(t.record.explain);
  });

  it("says plainly what it could not read; a failed text read never shows zero words or no deviations", async () => {
    await show(port(Promise.resolve({ kind: "unavailable" }), Promise.reject(new Error("pad"))));
    const list = rows();
    expect(list).toHaveLength(5);
    for (const i of [0, 2, 3]) expect(list[i]).toContain(t.unavailable);
    expect(list[0]).not.toContain("0 riječi");
    expect(list[3]).not.toContain("bez odstupanja");
    expect(list[0]).toContain(t.words.rangeUnknown);
    expect(list[4]).toContain(t.record.receiptUnknown);
  });

  it("someone else's work (404) reads as unavailable, never as an empty work", async () => {
    await show(port(Promise.resolve({ kind: "notFound" }), Promise.resolve({ range: null, receipt: undefined })));
    expect(rows()[0]).toContain(t.unavailable);
    expect(rows()[2]).not.toContain("0 citiranih izvora");
  });

  it("puts the same rows in the clipboard and says so; a missing clipboard is said, not silent", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    await show(port(Promise.resolve({ kind: "ready", document: DOC })));
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === t.copy)!;
    await act(async () => { button.click(); });
    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = (writeText.mock.calls[0] as unknown as [string])[0];
    expect(copied.startsWith(t.heading)).toBe(true);
    expect(copied).toContain("Riječi: 4 riječi");
    expect(copied).toContain(t.record.explain);
    expect(host.textContent).toContain(t.copied);

    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    await act(async () => { button.click(); });
    expect(host.textContent).toContain(t.copyFailed);
  });

  it("draws five figures; a part that was not read has neither a number nor a picture", async () => {
    const figure = (id: string) => host.querySelector(`[data-figure="${id}"]`)!;
    await show(port(Promise.resolve({ kind: "ready", document: DOC })));
    expect(host.querySelectorAll("[data-figure]")).toHaveLength(5);
    expect(figure("words").textContent).toBe("4riječi, traži se 2 do 10");
    for (const id of ["words", "time", "sources", "lekta", "record"] as const) {
      // What a number is and is not stands behind "Što brojke znače", not under the number.
      expect(host.querySelector(`details [data-meaning="${id}"]`)?.textContent).toBe(meaning[id]);
      expect(figure(id).querySelector("[data-meaning]")).toBeNull();
      expect(figure(id).closest("details")).toBeNull();
    }
    expect(figure("words").querySelector('[data-part="wanted"]')!.getAttribute("x")).toBe("16");
    expect(figure("words").querySelector('[data-part="mark"]')!.getAttribute("x")).toBe("32");
    expect(figure("time").querySelectorAll("[data-long]")).toHaveLength(1);
    expect(figure("record").textContent).toBe("Cjelovitzapis pisanja");
    act(() => root.unmount());
    root = createRoot(host);
    await show(port(Promise.resolve({ kind: "unavailable" })));
    for (const id of ["words", "sources", "lekta"]) {
      expect(figure(id).textContent).toContain(t.glance.missing);
      expect(figure(id).querySelector("svg, i")).toBeNull();
      expect(host.querySelector(`[data-meaning="${id}"]`)).toBeNull();
    }
  });
});

it("R-53: a figure with a place on the page links there, the others stay text", async () => {
  await act(async () => { root.render(h(WorkDigest, { port: port(Promise.resolve({ kind: "ready", document: DOC })), documentId: "rad-ogledni-a",
    summary: SUMMARY, details: null, links: { words: "#kako-je-nastao", record: "#sm-praznine" } })); });
  expect([...host.querySelectorAll("li[data-figure] a[data-jump]")].map((a) => [a.closest("li")!.getAttribute("data-figure"), a.getAttribute("href")]))
    .toEqual([["words", "#kako-je-nastao"], ["record", "#sm-praznine"]]);
});

it("R-27: says the writing time is derived only when a time is shown", async () => {
  await show(port(Promise.resolve({ kind: "ready", document: DOC })));
  expect(host.textContent).toContain(t.derived);
  await act(async () => { root.render(h(WorkDigest, { port: port(Promise.resolve({ kind: "ready", document: DOC })), documentId: "rad-ogledni-a",
    summary: SUMMARY, details: null })); });
  expect(host.textContent).not.toContain(t.derived);
});

it("EF-187/188: the student's plain view and teacher's card pair the same limits with each value", async () => {
  const source = port(Promise.resolve({ kind: "ready", document: DOC }));
  const read = () => [...host.querySelectorAll("[data-figure]")].map((li) => [
    li.getAttribute("data-figure"), li.querySelector("b")?.textContent, host.querySelector(`[data-meaning="${li.getAttribute("data-figure")}"]`)?.textContent,
  ]);
  await show(source);
  const teacher = read();
  expect(teacher).toHaveLength(5);
  await act(async () => root.render(h(WorkDigest, {
    port: source, documentId: "rad-ogledni-a", summary: SUMMARY, details: { activeEditingMinutes: 45, keyEvents: [] },
    plain: true, links: { words: "#kako-je-nastao", time: "#kako-je-nastao" },
  })));
  expect(read()).toEqual(teacher);
  expect(host.querySelectorAll("[data-meaning]")).toHaveLength(5);
});

it.each([teacherLinks, studentLinks])("R-176 gives every figure a focusable destination and opens the right explanation", async links => {
  const source = port(Promise.resolve({ kind: "ready", document: DOC }));
  await act(async () => root.render(h("div", { onClick: onJump },
    h("h2", { id: "kako-je-nastao" }), h("h2", { id: "sm-praznine" }),
    h(WorkDigest, { port: source, documentId: "rad-ogledni-a", summary: SUMMARY, details: { activeEditingMinutes: 45, keyEvents: [] }, links }))));
  const anchors = host.querySelectorAll<HTMLAnchorElement>("[data-figure] b a[data-jump]");
  expect(anchors).toHaveLength(5);
  for (const link of anchors) {
    const id = link.closest<HTMLElement>("[data-figure]")!.dataset.figure as keyof typeof t.title;
    const target = host.querySelector<HTMLElement>(links[id])!;
    expect(link.getAttribute("href")).toBe(links[id]);
    expect(link.getAttribute("aria-label")).toContain(t.title[id]);
    target.scrollIntoView = vi.fn();
    const fold = target.closest("details");
    if (fold) fold.open = false;
    await act(async () => link.click());
    expect(document.activeElement).toBe(target);
    if (links[id].startsWith("#sm-mjera-")) {
      expect(fold?.open).toBe(true);
      expect(target.closest("li")?.textContent).toContain(t.title[id]);
      expect(target.textContent).toBeTruthy();
    }
  }
  for (const id of ["words", "time"] as const) {
    const target = host.querySelector<HTMLElement>(`#${explanationId(id)}`)!;
    target.scrollIntoView = vi.fn();
    const fold = target.closest("details")!;
    fold.open = false;
    const link = host.querySelector<HTMLAnchorElement>(`[data-figure="${id}"] a[href="#${target.id}"]`)!;
    await act(async () => link.click());
    expect(document.activeElement).toBe(target);
    expect(fold.open).toBe(true);
    expect(target.textContent).toContain(t[id].explain);
  }
  expect(source.document).toHaveBeenCalledTimes(1);
  expect(source.context).toHaveBeenCalledTimes(1);
});

it("keeps the jumped-to place in view while the page above it fills in, until the reader acts", async () => {
  let grow = () => {};
  vi.stubGlobal("ResizeObserver", class {
    constructor(changed: () => void) { grow = changed; }
    observe() {}
    disconnect() { grow = () => {}; }
  });
  await act(async () => root.render(h("div", { onClick: onJump }, h("a", { href: "#place", "data-jump": true }, "x"), h("h2", { id: "place" }))));
  const target = host.querySelector<HTMLElement>("#place")!;
  const scroll = vi.fn();
  target.scrollIntoView = scroll;
  await act(async () => host.querySelector("a")!.click());
  scroll.mockClear();
  grow();
  expect(scroll).toHaveBeenCalledTimes(1);
  dispatchEvent(new Event("wheel"));
  grow();
  expect(scroll).toHaveBeenCalledTimes(1);
  vi.unstubAllGlobals();
});
