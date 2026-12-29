// @vitest-environment jsdom
// ED-REPRODUKCIJA-RED: the edges of the replay's window: nothing to play, a row taken off while it glides, the key open
// when playback stops on a mark, and a session that starts after a gap of the record.

import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildRecordV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { replayStepsFor } from "@/client/replay";
import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, citeAndFootnote, pasteAt, typeAt, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";
import { buildRecord, jcsOf, recordSchema, sha, startNode, type RecordSegmentPlan } from "@/client/replay-record/replay-record.fixture";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { N09Player } from "./ReplayPage";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";
import { closeButton, flip, openLegend, setSpeed } from "./settings.fixture";
import { panelMessages as pm } from "./panel.messages.hr";
import { enterAt } from "./enter.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/replay", async (original) => ({ ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(() => new Promise(() => {})) }));

let root: Root | null = null;
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 1, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 2, lastIndex: 2, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];
async function build(edits: V3Edit[][]) {
  const r = await buildRecordV3(edits);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  return player;
}
type Player = Awaited<ReturnType<typeof build>>;
function show(player: Player, sessions?: readonly ReplaySession[]): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, sessions })));
  return host;
}
const byText = (within: ParentNode, text: string) => [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text)!;
const win = (host: HTMLElement) => host.querySelector<HTMLElement>(`[role=dialog][aria-label="${m.popTitle}"]`)!;
const shown = (host: HTMLElement) => host.querySelector("[role=status] b")!.textContent;
const tab = (host: HTMLElement, n: number) =>
  [...host.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${m.sideSessionsTitle}"] button`)].find((b) => b.textContent === m.markerLabel(n))!;
const lane = (host: HTMLElement, n: number) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.getAttribute("aria-label") === m.lanePlay(n) || b.getAttribute("aria-label") === m.laneStop(n))!;

describe("N09Player: the edges of the replay's window", () => {
  it("offers 30 s, 2 min and 10 min without sessions and ends a short record early", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]);
    const host = show(built);
    const group = host.querySelector('[role=group][aria-label="Brzi pregled"]')!;
    expect([...group.querySelectorAll("button")].map(b => b.textContent)).toEqual(["30 sekundi", "2 minute", "10 minuta"]);
    vi.useFakeTimers();
    act(() => byText(group, "10 minuta").click());
    expect(win(host).textContent).toContain("10 min");
    expect(win(host).textContent).toContain("Sve promjene");
    // Three changes take 3,6 s of the ten minutes: the review ends there.
    for (let i = 0; i < 3; i++) act(() => { vi.advanceTimersByTime(1500); });
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("false");
  });

  it("plays captions from the closed tools, pauses at a gap and announces the submitted change once", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]);
    const player: Player = { ...built, entries: [...built.entries, { entry: "gap", gap: "resumed", beforeIndex: 2 }] };
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(N09Player, { player, sessions: SESSIONS, submissions: [
      { kind: "submission", submissionId: "a", attempt: 1, revision: 1 },
      { kind: "withdrawal", submissionId: "a", attempt: 1, revision: 1 },
      { kind: "submission", submissionId: "b", attempt: 2, revision: 3 },
    ] })));
    const fold = host.querySelector("#rp-more")!.closest("details")!;
    expect(fold.open).toBe(false);
    vi.useFakeTimers();
    act(() => fold.querySelector("summary")!.click());
    act(() => byText(fold, "Pregled s titlovima").click());
    const window = win(host);
    const play = window.querySelector<HTMLButtonElement>("[data-play]")!;
    const caption = () => window.querySelector("[data-review-caption]")!.textContent!;
    expect(window.querySelector("[data-caption-estimate]")?.textContent?.trim()).toBe("Oko 12 s pri 1×, bez stanki.");
    expect(caption()).toContain("Sesija 1");
    expect(caption()).not.toContain("Predaja");
    expect(play.getAttribute("aria-pressed")).toBe("true");
    act(() => { vi.advanceTimersByTime(3999); });
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    act(() => { vi.advanceTimersByTime(1); });
    expect(caption()).toContain("Praznina u zapisu.");
    expect(play.getAttribute("aria-pressed")).toBe("false");
    act(() => { vi.advanceTimersByTime(20000); });
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    act(() => play.click());
    act(() => { vi.advanceTimersByTime(4000); });
    expect(caption()).toContain("Sesija 2");
    expect(caption()).toContain("Ova je verzija rada predana.");
    expect(window.querySelector("[data-review-caption]")?.getAttribute("aria-hidden")).toBe("true");
    expect(window.querySelector("[role=status]")!.textContent).toBe(m.sliderValue(3, 3) + " " + caption());
    act(() => byText(window, "Nastavi cijeli rad").click());
    expect(window.querySelector("[data-review-caption]")).toBeNull();
    expect(window.querySelector("[data-caption-estimate]")).toBeNull();
  });

  it("holds the first caption at a late start, including when play returns from the end", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")]]);
    const host = show({ ...built, entries: [{ entry: "gap", gap: "starts_later", beforeIndex: 1 }, ...built.entries] });
    const fold = host.querySelector("#rp-more")!.closest("details")!;
    vi.useFakeTimers();
    act(() => fold.querySelector("summary")!.click());
    act(() => byText(fold, "Pregled s titlovima").click());
    const play = win(host).querySelector<HTMLButtonElement>("[data-play]")!;
    const held = () => {
      expect(shown(host)).toBe(m.sliderValue(1, 2));
      expect(win(host).querySelector("[data-review-caption]")?.textContent).toContain("Praznina u zapisu.");
      expect(play.getAttribute("aria-pressed")).toBe("false");
    };
    held();
    act(() => play.click());
    act(() => { vi.advanceTimersByTime(4000); });
    expect(shown(host)).toBe(m.sliderValue(2, 2));
    act(() => { vi.advanceTimersByTime(4000); });
    expect(play.getAttribute("aria-pressed")).toBe("false");
    act(() => play.click());
    held();
  });

  it("names the checked change of the loaded record independently of session time and playback position", async () => {
    const host = show(await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]), SESSIONS);
    const boundary = () => host.querySelector("[data-replay-boundary]")?.textContent;
    expect(boundary()).toBe("Učitani zapis provjeren je do promjene 3.");
    act(() => win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.first}"]`)!.click());
    expect(boundary()).toBe(m.checkedThrough(3));
  });

  it("does not attribute a checkpoint's matching words to a paste before the gap", async () => {
    const first: RecordSegmentPlan = { at: "10:00", events: [{ source: "paste", edit: (tr) => { tr.insert(1, recordSchema.text("X")); } }] };
    const pasted = buildRecord(startNode, [first]).ends[0]!;
    const changedStart = pasted.type.create(pasted.attrs, pasted.content.replaceChild(1,
      recordSchema.nodes.heading!.create(pasted.child(1).attrs, recordSchema.text("Drugi naslov"))));
    const record = buildRecord(startNode, [first,
      { at: "10:05", from: changedStart, events: [{ edit: (tr) => { tr.insert(1, recordSchema.text("Y")); } }] },
    ]);
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head,
      resumeDocuments: { [sha(jcsOf(changedStart))]: jcsOf(changedStart) } }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    const host = show(player);
    expect(host.querySelector("[data-replay-boundary]")?.textContent).toBe(m.checkedWithGaps(2));
    const window = win(host);
    act(() => window.querySelector<HTMLButtonElement>(`button[aria-label="${m.first}"]`)!.click());
    expect(window.querySelector('[role=document] [data-origin="pasted"]')!.textContent).toBe("X");
    act(() => window.querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
    expect(window.querySelector('[role=document] [data-origin="pasted"]')).toBeNull();
    act(() => window.querySelector<HTMLButtonElement>(`[data-rp-drawer] li button[aria-label="${pm.beforeLabel}"]`)!.click());
    expect(window.querySelector("[role=document]")!.textContent).toContain("XOdlomak A lorem.");
    expect(window.querySelector('[role=document] [data-origin="pasted"]')).toBeNull();
  });

  it("shows the verified resume checkpoint for Before, without hiding the gap", async () => {
    const changedStart = startNode.type.create(startNode.attrs, startNode.content.replaceChild(0,
      recordSchema.nodes.paragraph!.create({ nodeId: startNode.firstChild!.attrs.nodeId }, recordSchema.text("Drugi tekst."))));
    const record = buildRecord(startNode, [
      { at: "10:00", events: [{ edit: (tr) => { tr.insert(1, recordSchema.text("X")); } }] },
      { at: "10:05", from: changedStart, events: [{ edit: (tr) => { tr.insert(1, recordSchema.text("Y")); } }] },
    ]);
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head,
      resumeDocuments: { [sha(jcsOf(changedStart))]: jcsOf(changedStart) } }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    const host = show(player);
    const window = win(host);
    act(() => window.querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
    expect(window.querySelector("[role=document]")!.textContent).toContain("YDrugi tekst.");
    act(() => window.querySelector<HTMLButtonElement>(`[data-rp-drawer] li button[aria-label="${pm.beforeLabel}"]`)!.click());
    expect(window.querySelector("[role=document]")!.textContent).toContain("Drugi tekst.");
    expect(window.querySelector("[role=document]")!.textContent).not.toContain("XOdlomak A");
    expect(window.querySelector("[role=document]")!.textContent).not.toContain("YDrugi");
    expect(window.querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapResumed);
    act(() => window.querySelector<HTMLButtonElement>(`[data-rp-drawer] li button[aria-label="${pm.afterLabel}"]`)!.click());
    expect(window.querySelector("[role=document]")!.textContent).toContain("YDrugi tekst.");
  });

  it("names a new empty paragraph in the list, on the phone's row and on the track, and marks whole words", async () => {
    const end = 1 + startNode.firstChild!.content.size;
    const D = "aaaaaaaa-0000-4000-8000-000000000004";
    const record = buildRecord(startNode, [{ at: "10:00", events: [
      { edit: (tr) => { tr.insert(3, recordSchema.text("š")); } },
      { edit: (tr) => { enterAt(tr, end + 1, D); } },
      { edit: (tr) => { tr.addMark(1, 5, recordSchema.marks.bold!.create()); } },
    ] }]);
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    const window = win(show(player, [{ ...SESSIONS[0]!, lastIndex: 0 }]));
    const go = (label: string) => act(() => window.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    const named = () => [window.querySelector("li[data-kind] [aria-current=step] strong")!.textContent, window.querySelector("[data-rp-mobile-row] b")!.textContent];
    go(m.first);
    expect([...window.querySelectorAll("[role=document] ins")].map((el) => el.textContent)).toEqual(["Odšlomak"]);
    expect(window.querySelector("li[data-kind=type]")!.textContent).toContain("Odšlomak");
    go(m.stepForward);
    expect(named()).toEqual([km.title.paragraph, km.title.paragraph]);
    expect(window.querySelector("input[type=range]")!.getAttribute("aria-valuetext")).toContain(km.title.paragraph.toLowerCase());
    // A kind of its own, so it is counted neither as formatting nor as typing.
    expect(window.querySelector<HTMLElement>("li[data-kind]:has([aria-current=step])")!.dataset.kind).toBe("paragraph");
    expect([...window.querySelectorAll(`[aria-label="${km.filterLabel}"] button`)].map((el) => el.textContent)).toEqual([km.done.type, km.done.paragraph, km.done.format].map((word) => `${word[0]!.toUpperCase()}${word.slice(1)} 1`));
    go(m.last);
    expect(named()).toEqual([km.title.format, km.title.format]);
  });
  it("shows an identifier with the change before it: one count everywhere, and a link names the record's own step", async () => {
    const end = 1 + startNode.firstChild!.content.size;
    const D = "aaaaaaaa-0000-4000-8000-000000000004";
    const record = buildRecord(startNode, [{ at: "10:00", events: [
      { edit: (tr) => { tr.insert(1, recordSchema.text("X")); } },
      { edit: (tr) => { enterAt(tr, end + 1, D); } },
      { source: "paste", edit: (tr) => { tr.insert(end + 3, recordSchema.text("novo")); } },
    ] }]);
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    expect(player.total).toBe(4);
    const writeText = vi.fn((_: string) => Promise.resolve());
    vi.stubGlobal("navigator", { ...window.navigator, clipboard: { writeText } });
    const openAt = async (index: number) => {
      act(() => root?.unmount());
      document.body.innerHTML = "";
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      act(() => root!.render(h(N09Player, { player, sessions: [{ ...SESSIONS[0]!, lastIndex: 0 }], target: { kind: "step", index } })));
      const opened = win(host);
      const at = opened.querySelector<HTMLInputElement>("input[type=range]")!;
      await act(async () => { [...opened.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === tm.copyLink)!.click(); await Promise.resolve(); });
      return { host, opened, place: [Number(at.value), Number(at.max)], link: new URL(writeText.mock.lastCall![0]).searchParams.get("promjena") };
    };
    // The step with the identifier opens the change it is shown with; its link and every other one keep the record's number.
    const places = [];
    for (const step of [1, 2, 3, 4]) { const { place, link } = await openAt(step); places.push([step, place, link]); }
    expect(places).toEqual([[1, [1, 3], "1"], [2, [2, 3], "2"], [3, [2, 3], "2"], [4, [3, 3], "4"]]);

    const { opened } = await openAt(3);
    expect(opened.querySelector("[role=status] b")!.textContent).toBe(m.sliderValue(2, 3));
    expect(opened.querySelector("#rp-tab-changes")!.textContent).toBe(`${pm.tabChanges}3`);
    const filters = [...opened.querySelectorAll(`[role=group][aria-label="${km.filterLabel}"] button`)].map((b) => Number(b.textContent!.match(/\d+$/)![0]));
    expect(filters.reduce((sum, count) => sum + count, 0)).toBe(3);
    // The arrows go from the change before it to the one after it and never stop on the joined step.
    const go = (label: string) => act(() => opened.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    const at = () => opened.querySelector("[role=status] b")!.textContent;
    go(m.stepForward);
    expect(at()).toBe(m.sliderValue(3, 3));
    go(m.stepBack);
    expect(at()).toBe(m.sliderValue(2, 3));
    // The paper after it has the new paragraph with its identifier.
    expect(opened.querySelectorAll(`[role=document] [data-node-id="${D}"]`)).toHaveLength(1);
    act(() => opened.querySelector<HTMLButtonElement>("#rp-tab-sessions")!.click());
    expect(opened.querySelector("#rp-tabpanel li")!.textContent).toContain(km.countChanges(3));
  });

  describe("the place kept in this tab", () => {
    const key = "ductura.replay.step.34";
    const visit = async (kept: string | null) => {
      if (kept === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, kept);
      const player = await twoParagraphs();
      vi.stubGlobal("crypto", { subtle: { digest: async () => new Uint8Array([0x34]).buffer } });
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await act(async () => { root!.render(h(N09Player, { player, positionKey: "primjer", sessions: [{ ...SESSIONS[0]!, lastIndex: 0 }] })); await Promise.resolve(); });
      return host;
    };
    // Six steps of the record, four changes shown: 1 and 2, 3, 4 and 5, 6.
    const twoParagraphs = async () => {
      const end = 1 + startNode.firstChild!.content.size;
      const enterAndWrite = (at: number, id: string): RecordSegmentPlan["events"] => [
        { edit: (tr) => { enterAt(tr, at, id); } },
        { source: "paste", edit: (tr) => { tr.insert(at + 2, recordSchema.text("novo")); } },
      ];
      const record = buildRecord(startNode, [{ at: "10:00", events: [...enterAndWrite(end, "aaaaaaaa-0000-4000-8000-000000000004"), ...enterAndWrite(end + 6, "aaaaaaaa-0000-4000-8000-000000000005")] }]);
      const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
      if (!player.ok) throw new Error(player.reason);
      expect(player.total).toBe(6);
      return player;
    };
    afterEach(() => sessionStorage.removeItem(key));

    it.each([[2, 1], [3, 2], [5, 3]])("step %i of the record, kept before the identifiers were joined, is offered as change %i", async (step, change) => {
      const host = await visit(String(step));
      expect([...host.querySelectorAll("button")].map((b) => b.textContent)).toContain(m.resumePosition(change));
    });

    it("is written as the record's own step, and at the end nothing is kept, as before", async () => {
      const host = await visit(null);
      act(() => byText(host, m.popOpen).click());
      act(() => win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
      act(() => win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.stepBack}"]`)!.click());
      window.dispatchEvent(new Event("pagehide"));
      expect(sessionStorage.getItem(key)).toBe("4");
      act(() => win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
      window.dispatchEvent(new Event("pagehide"));
      expect(sessionStorage.getItem(key)).toBeNull();
    });
  });

  it("opens the window on a work with nothing to play, so the sheet can be read", async () => {
    const built = await build([[append(" Prva.")]]);
    // A record with no change in it: the work is there, and there is no step to play.
    const host = show({ ...built, entries: [], total: 0 });
    expect(host.querySelector("[data-replay-boundary]")).toBeNull();
    const open = byText(host, m.popOpen);
    expect(open.disabled).toBe(false);
    await act(async () => { open.click(); await new Promise((done) => setTimeout(done, 40)); });
    expect(win(host).hidden).toBe(false);
    expect(win(host).querySelector("[role=document]")).not.toBeNull();
    // Nothing plays: the play button stays off, and the focus is on the window's own close button.
    const play = win(host).querySelector<HTMLButtonElement>("button[data-play]")!;
    expect(play.disabled).toBe(true);
    expect(play.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(byText(win(host), m.popClose));
    act(() => byText(win(host), m.popClose).click());
    expect(document.activeElement).toBe(open);
  });

  it("lets go of a session's row taken off the page while it glides, so no frame is asked for ever after", async () => {
    // Motion is allowed, the rows have somewhere to slide to, and a row off the page reads 0 and keeps nothing set on it.
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => { frames.push(cb); return frames.length; });
    vi.stubGlobal("cancelAnimationFrame", () => undefined);
    const left = new WeakMap<Element, number>();
    const was = { left: Object.getOwnPropertyDescriptor(Element.prototype, "scrollLeft")!, width: Object.getOwnPropertyDescriptor(Element.prototype, "scrollWidth")! };
    Object.defineProperty(Element.prototype, "scrollLeft", {
      configurable: true,
      get(this: Element) { return this.isConnected ? left.get(this) ?? 0 : 0; },
      set(this: Element, value: number) { if (this.isConnected) left.set(this, value); },
    });
    Object.defineProperty(Element.prototype, "scrollWidth", { configurable: true, get: () => 500 });
    // jsdom lays nothing out: the playhead is said to stand 300 px into its row, so the row has an aim to glide to.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      const x = this.matches("[data-lane] [data-here]") ? 300 : 0;
      return { x, y: 0, left: x, top: 0, right: x, bottom: 0, width: 0, height: 0, toJSON: () => ({}) };
    });
    try {
      const host = show(await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]), SESSIONS);
      const gliding = host.querySelector<HTMLElement>("[data-lane]")!;
      expect(Number(gliding.dataset.aim)).toBeGreaterThan(1);
      expect(frames.length).toBeGreaterThan(0);
      // Another session's row is shown before the first frame: the row that glided is no longer on the page.
      act(() => tab(host, 1).click());
      expect(gliding.isConnected).toBe(false);
      for (let i = 0; i < 300 && frames.length > 0; i++) act(() => { for (const cb of frames.splice(0)) cb(0); });
      expect(frames).toHaveLength(0);
    } finally {
      Object.defineProperty(Element.prototype, "scrollLeft", was.left);
      Object.defineProperty(Element.prototype, "scrollWidth", was.width);
    }
  });

  it("stops playback when the key is opened, and leaves the focus in the key", async () => {
    const host = show(await build([[citeAndFootnote, typeAt(3, "A"), pasteAt(3, "Sintetični zalijepljeni odlomak teksta."), typeAt(3, "B"), typeAt(3, "C")]]));
    await act(async () => { byText(host, m.popOpen).click(); await new Promise((done) => setTimeout(done, 40)); });
    flip(host, m.pauseAtMarks);
    // Playback starts again from the first change under the test's own clock, and the key is opened while it plays.
    vi.useFakeTimers();
    const region = host.querySelector("[role=group]")!;
    for (const key of ["Home", " "]) act(() => { region.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("true");
    const close = closeButton(openLegend(win(host)));
    const at = shown(host);
    for (let i = 0; i < 40; i++) await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    // Nothing goes on behind the key: the replay stands where it was, so no card behind it can ask for the focus.
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-label")).toBe(m.play);
    expect(shown(host)).toBe(at);
    expect(document.activeElement).toBe(close);
  });

  it("pauses at a resumed checkpoint even at 128x and continues once on request", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća."), append(" Kraj.")]]);
    const host = show({ ...built, entries: [...built.entries, { entry: "gap", gap: "resumed", beforeIndex: 3 }] }, SESSIONS);
    vi.useFakeTimers();
    act(() => byText(host, m.popOpen).click());
    setSpeed(win(host), 128);
    // The settings paused it on the empty sheet; from there it plays the whole work.
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    act(() => { vi.advanceTimersByTime(900); });
    expect(shown(host)).toBe(m.sliderValue(1, 4));
    act(() => { vi.advanceTimersByTime(16); });
    expect(shown(host)).toBe(m.sliderValue(3, 4));
    expect(win(host).querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapTitle);
    const play = win(host).querySelector<HTMLButtonElement>("button[data-play]")!;
    expect(play.getAttribute("aria-pressed")).toBe("false");
    act(() => { vi.advanceTimersByTime(5000); });
    expect(shown(host)).toBe(m.sliderValue(3, 4));
    act(() => play.click());
    act(() => { vi.advanceTimersByTime(16); });
    expect(shown(host)).toBe(m.sliderValue(4, 4));
  });

  it("pauses a quick review once per position, including consecutive checked continuations", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća."), append(" Kraj.")]]);
    const gaps = [1, 2, 3].map(beforeIndex => ({ entry: "gap" as const, gap: "resumed" as const, beforeIndex }));
    const host = show({ ...built, entries: [...built.entries, ...gaps] }, SESSIONS);
    vi.useFakeTimers();
    act(() => byText(host, "30 s").click());
    const play = win(host).querySelector<HTMLButtonElement>("button[data-play]")!;
    for (const index of [1, 2, 3]) {
      expect(shown(host)).toBe(m.sliderValue(index, 4));
      expect(play.getAttribute("aria-pressed")).toBe("false");
      expect(win(host).querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapResumed);
      act(() => play.click());
      act(() => { vi.advanceTimersByTime(5000); });
    }
    expect(shown(host)).toBe(m.sliderValue(4, 4));
    act(() => { vi.advanceTimersByTime(5000); });
    act(() => play.click());
    expect(shown(host)).toBe(m.sliderValue(1, 4));
    expect(play.getAttribute("aria-pressed")).toBe("false");
    act(() => play.click());
    act(() => { vi.advanceTimersByTime(5000); });
    expect(shown(host)).toBe(m.sliderValue(2, 4));
    act(() => { win(host).dispatchEvent(new KeyboardEvent("keydown", { key: "r", bubbles: true, cancelable: true })); });
    expect(shown(host)).toBe(m.sliderValue(1, 4));
    expect(play.getAttribute("aria-pressed")).toBe("false");
  });

  it("stops when a repeated session begins at a gap, also on automatic return", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća."), append(" Kraj.")]]);
    const host = show({ ...built, entries: [...built.entries, { entry: "gap", gap: "resumed", beforeIndex: 3 }] }, SESSIONS);
    vi.useFakeTimers();
    act(() => byText(host, m.popOpen).click());
    const player = win(host);
    const play = player.querySelector<HTMLButtonElement>("button[data-play]")!;
    act(() => player.querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
    act(() => player.querySelector<HTMLButtonElement>(`button[aria-label="${tm.repeatTitle}"]`)!.click());
    act(() => byText(player.querySelector("#rp-repeat")!, tm.repeatSession(2)).click());
    for (let cycle = 0; cycle < 2; cycle++) {
      expect(shown(host)).toBe(m.sliderValue(3, 4));
      expect(play.getAttribute("aria-pressed")).toBe("false");
      act(() => play.click());
      act(() => { vi.advanceTimersByTime(5000); });
      expect(shown(host)).toBe(m.sliderValue(4, 4));
      act(() => { vi.advanceTimersByTime(900); });
    }
  });

  it("waits at a verified continuation before playing the next edit", async () => {
    const resume = startNode.type.create(startNode.attrs, startNode.content.replaceChild(0,
      recordSchema.nodes.paragraph!.create({ nodeId: startNode.firstChild!.attrs.nodeId }, recordSchema.text("Drugi tekst."))));
    const record = buildRecord(startNode, [
      { at: "10:00", events: [{ edit: tr => { tr.insert(1, recordSchema.text("X")); } }] },
      { at: "10:05", from: resume, events: [
        { edit: tr => { tr.insert(1, recordSchema.text("Y")); } },
        { edit: tr => { tr.insert(1, recordSchema.text("Z")); } },
      ] },
    ]);
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head,
      resumeDocuments: { [sha(jcsOf(resume))]: jcsOf(resume) } }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    const host = show(player);
    vi.useFakeTimers();
    act(() => byText(host, m.popOpen).click());
    const play = win(host).querySelector<HTMLButtonElement>("button[data-play]")!;
    const sheet = () => win(host).querySelector("[role=document]")!.textContent;
    act(() => { vi.advanceTimersByTime(5000); });
    expect(play.getAttribute("aria-pressed")).toBe("false");
    expect(sheet()).toContain("XOdlomak A");
    expect(win(host).querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapStartsLater);
    act(() => play.click());
    act(() => { vi.advanceTimersByTime(5000); });
    expect(play.getAttribute("aria-pressed")).toBe("false");
    expect(sheet()).toContain("YDrugi tekst.");
    expect(sheet()).not.toContain("ZYDrugi");
    expect(win(host).querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapResumed);
    act(() => play.click());
    act(() => { vi.advanceTimersByTime(5000); });
    expect(sheet()).toContain("ZYDrugi tekst.");
    const selection = window.getSelection()!;
    const range = document.createRange();
    range.selectNodeContents(win(host).querySelector("[role=document] [data-node-id]")!);
    act(() => {
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    });
    act(() => byText(win(host), "Reproduciraj odabir").click());
    expect(play.getAttribute("aria-pressed")).toBe("false");
    expect(sheet()).toContain("YDrugi tekst.");
    expect(sheet()).not.toContain("ZYDrugi");
    act(() => play.click());
    act(() => { vi.advanceTimersByTime(5000); });
    expect(sheet()).toContain("ZYDrugi tekst.");
  });

  it("shows a broken chain of the record as a break of the record, with the changes before it all kept", async () => {
    const changedStart = startNode.type.create(startNode.attrs, startNode.content.replaceChild(0,
      recordSchema.nodes.paragraph!.create({ nodeId: startNode.firstChild!.attrs.nodeId }, recordSchema.text("Drugi tekst."))));
    const record = buildRecord(startNode, [
      { at: "10:00", events: [{ edit: (tr) => { tr.insert(1, recordSchema.text("X")); } }] },
      { at: "10:05", from: changedStart, events: [{ edit: (tr) => { tr.insert(1, recordSchema.text("Y")); } }] },
    ]);
    // No document to resume from is given: the second segment does not follow the first one.
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    expect(messagesHr.replay.gapTitle).toBe("Praznina u zapisu");
    expect(player.entries.filter((e) => e.entry === "gap")).not.toHaveLength(0);
    expect(player.entries.filter((e) => e.entry === "change")).toHaveLength(1);
    const host = show(player);
    expect(host.querySelector("[data-replay-boundary]")?.textContent).toBe(m.checkedUntilBreak(1));
    act(() => win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
    expect(win(host).querySelector("[role=note]")!.textContent).toContain("Praznina u zapisu");
  });

  it("starts a session that follows a gap of the record at its first change, where the gap is said", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]);
    // The v3 fixture writes no break: the gap the record goes on after is added before the second session's first change.
    const host = show({ ...built, entries: [...built.entries, { entry: "gap" as const, gap: "resumed" as const, beforeIndex: 3 }] }, SESSIONS);
    act(() => lane(host, 2).click());
    expect(win(host).hidden).toBe(true);
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("false");
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    expect(win(host).querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapTitle);
  });

  it("holds a beat on the work as the session found it when no gap comes before the session", async () => {
    const host = show(await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]), SESSIONS);
    act(() => lane(host, 2).click());
    expect(shown(host)).toBe(m.sliderValue(2, 3));
  });
});

it.each(["teacher", "student"] as const)("%s sees the same browser report and the film continues", async perspective => {
  const built = await buildRecordV4([
    [s => s.tr.insertText("More", 1)],
    [{ source: "unattributed", edit: s => s.tr.insertText(" i", 5) }],
    [s => s.tr.insertText(" obala", 7)],
  ]);
  const record = {
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    stepsNotReceived: { [built.hashes[1]!]: { statedBy: "client" as const } },
  };
  const player = await buildReplayPlayer(record, replayStepsFor(record)!);
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, perspective, sessions: SESSIONS, sample: true })));
  const fold = host.querySelector("#rp-more")!.closest("details")!;
  vi.useFakeTimers();
  act(() => fold.querySelector("summary")!.click());
  act(() => byText(fold, "Pregled s titlovima").click());
  const caption = () => win(host).querySelector("[data-review-caption]")!.textContent!;
  expect(win(host).querySelector(".vrh [role=note]")?.textContent).toBe("Ogledni podaci");
  expect(caption()).not.toContain("zaprimljen");
  act(() => { vi.advanceTimersByTime(4000); });
  expect(caption()).toContain("Dio koraka pisanja prije promjene 2 nije zaprimljen.");
  expect(caption()).toContain(messagesHr.replay.stepsNotReceivedNote);
  expect(caption()).not.toMatch(/Praznina u zapisu|Upisano u Ducturi|opaženo/);
  expect(win(host).querySelector("[data-play]")?.getAttribute("aria-pressed")).toBe("true");
  act(() => { vi.advanceTimersByTime(4000); });
  expect(caption()).not.toContain("zaprimljen");
  expect(shown(host)).toBe(m.sliderValue(3, 3));
});

it("never labels an ordinary work as a sample based on its name", async () => {
  const player = await build([[append(" Tekst.")]]);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, work: "Ogledni podaci" })));
  expect(win(host).querySelector(".vrh [role=note]")).toBeNull();
});
