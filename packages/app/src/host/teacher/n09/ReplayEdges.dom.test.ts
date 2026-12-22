// @vitest-environment jsdom
// ED-REPRODUKCIJA-RED: the edges of the replay's window: nothing to play, a row taken off while it glides, the key open
// when playback stops on a mark, and a session that starts after a gap of the record.

import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, citeAndFootnote, pasteAt, typeAt, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";
import { buildRecord, jcsOf, recordSchema, sha, startNode, type RecordSegmentPlan } from "@/client/replay-record/replay-record.fixture";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { N09Player } from "./ReplayPage";
import { kindMessages as km, n09Messages as m } from "./messages.hr";
import { flip } from "./settings.fixture";
import { panelMessages as pm } from "./panel.messages.hr";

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
    const window = win(host);
    act(() => window.querySelector<HTMLButtonElement>(`button[aria-label="${m.first}"]`)!.click());
    expect(window.querySelector('[role=document] [data-origin="pasted"]')!.textContent).toBe("X");
    act(() => window.querySelector<HTMLButtonElement>(`button[aria-label="${m.last}"]`)!.click());
    expect(window.querySelector('[role=document] [data-origin="pasted"]')).toBeNull();
    act(() => window.querySelector<HTMLButtonElement>(`[data-rp-mobile-row] button[aria-label="${pm.beforeLabel}"]`)!.click());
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
    act(() => window.querySelector<HTMLButtonElement>(`[data-rp-mobile-row] button[aria-label="${pm.beforeLabel}"]`)!.click());
    expect(window.querySelector("[role=document]")!.textContent).toContain("Drugi tekst.");
    expect(window.querySelector("[role=document]")!.textContent).not.toContain("XOdlomak A");
    expect(window.querySelector("[role=document]")!.textContent).not.toContain("YDrugi");
    expect(window.querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapResumed);
    act(() => window.querySelector<HTMLButtonElement>(`[data-rp-mobile-row] button[aria-label="${pm.afterLabel}"]`)!.click());
    expect(window.querySelector("[role=document]")!.textContent).toContain("YDrugi tekst.");
  });

  it("names a new empty paragraph in the list, on the phone's row and on the track, and marks whole words", async () => {
    const end = 1 + startNode.firstChild!.content.size;
    const D = "aaaaaaaa-0000-4000-8000-000000000004";
    const record = buildRecord(startNode, [{ at: "10:00", events: [
      { edit: (tr) => { tr.insert(3, recordSchema.text("š")); } },
      { edit: (tr) => { tr.split(end + 1, 1, [{ type: recordSchema.nodes.paragraph!, attrs: { nodeId: null } }]).setNodeAttribute(end + 2, "nodeId", D); } },
      { edit: (tr) => { tr.addMark(1, 5, recordSchema.marks.bold!.create()); } },
    ] }]);
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments, head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    const window = win(show(player, [{ ...SESSIONS[0]!, lastIndex: 0 }]));
    const go = (label: string) => act(() => window.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click());
    const named = () => [window.querySelector("li[data-kind] [aria-current=step] strong")!.textContent, window.querySelector("[data-rp-mobile-row] button span span")!.textContent];
    go(m.first);
    // The caret stays after the letter put in; the mark goes on to the end of the word.
    expect(window.querySelector("[role=document] ins")!.textContent).toBe("Odš");
    expect([...window.querySelectorAll("[role=document] ins")].map((el) => el.textContent).join("")).toBe("Odšlomak");
    expect(window.querySelector("li[data-kind=type]")!.textContent).toContain("Odšlomak");
    go(m.stepForward);
    expect(named()).toEqual([km.newParagraph, km.newParagraph]);
    expect(window.querySelector("input[type=range]")!.getAttribute("aria-valuetext")).toContain(km.newParagraph.toLowerCase());
    // Its kind, its icon and its filter are those of formatting still.
    expect(window.querySelector<HTMLElement>("li[data-kind]:has([aria-current=step])")!.dataset.kind).toBe("format");
    go(m.last);
    expect(named()).toEqual([km.title.format, km.title.format]);
  });
  it("opens the window on a work with nothing to play, so the sheet can be read", async () => {
    const built = await build([[append(" Prva.")]]);
    // A record with no change in it: the work is there, and there is no step to play.
    const host = show({ ...built, entries: [], total: 0 });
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

  it("leaves the focus in the key when playback stops on a mark behind it", async () => {
    const host = show(await build([[citeAndFootnote, typeAt(3, "A"), pasteAt(3, "Sintetični zalijepljeni odlomak teksta."), typeAt(3, "B"), typeAt(3, "C")]]));
    await act(async () => { byText(host, m.popOpen).click(); await new Promise((done) => setTimeout(done, 40)); });
    flip(host, m.pauseAtMarks);
    // Playback starts again from the first change under the test's own clock, and the key is opened while it plays.
    vi.useFakeTimers();
    const region = host.querySelector("[role=group]")!;
    for (const key of ["Home", " "]) act(() => { region.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("true");
    act(() => byText(win(host), m.popLegend).click());
    const close = byText(win(host).querySelector<HTMLElement>("#rp-legend")!, m.popClose);
    close.focus();
    for (let i = 0; i < 40; i++) await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    // Playback stopped on the paste, and its card with "Nastavi" is there, behind the key.
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-label")).toBe(m.play);
    expect(byText(win(host), m.eventGo)).toBeDefined();
    expect(document.activeElement).toBe(close);
  });

  it("shows a resumed checkpoint even at 128x and continues to the end without stopping", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća."), append(" Kraj.")]]);
    const host = show({ ...built, entries: [...built.entries, { entry: "gap", gap: "resumed", beforeIndex: 3 }] }, SESSIONS);
    vi.useFakeTimers();
    act(() => byText(host, m.popOpen).click());
    const speed = win(host).querySelector<HTMLSelectElement>(`select[aria-label="${m.speed}"]`)!;
    act(() => { speed.value = "128"; speed.dispatchEvent(new Event("change", { bubbles: true })); });
    act(() => { vi.advanceTimersByTime(900); });
    expect(shown(host)).toBe(m.sliderValue(1, 4));
    act(() => { vi.advanceTimersByTime(16); });
    expect(shown(host)).toBe(m.sliderValue(3, 4));
    expect(win(host).querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapTitle);
    act(() => { vi.advanceTimersByTime(16); });
    expect(shown(host)).toBe(m.sliderValue(4, 4));
  });

  it("starts a session that follows a gap of the record at its first change, where the gap is said", async () => {
    const built = await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]);
    // The v3 fixture writes no break: the gap the record goes on after is added before the second session's first change.
    const host = show({ ...built, entries: [...built.entries, { entry: "gap" as const, gap: "resumed" as const, beforeIndex: 3 }] }, SESSIONS);
    act(() => lane(host, 2).click());
    expect(win(host).hidden).toBe(true);
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    expect(win(host).querySelector("[role=note]")!.textContent).toContain(messagesHr.replay.gapTitle);
  });

  it("holds a beat on the work as the session found it when no gap comes before the session", async () => {
    const host = show(await build([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]), SESSIONS);
    act(() => lane(host, 2).click());
    expect(shown(host)).toBe(m.sliderValue(2, 3));
  });
});
