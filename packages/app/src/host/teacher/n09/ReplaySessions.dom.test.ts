// @vitest-environment jsdom
// N-09 sessions over the mounted player (REPRO-SESIJE-WEB). Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axe from "axe-core";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, v3Start, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { displayMessages as dm } from "./display.messages.hr";
import type { ReplayTarget } from "../../shared/replay-entry/entry";
import { useReplayEntry } from "./useReplayEntry";
import { replayStart, sentenceStart } from "./start";
import { N09Player } from "./ReplayPage";
import { madeMessages } from "./made/messages.hr";
import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import { panelMessages as pm } from "./panel.messages.hr";
import { closeSettings, openMore, openSettings, pickScope, press as clickOn, rowButton, setMode, switchOf } from "./settings.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/replay", async (original) => ({ ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(() => new Promise(() => {})) }));

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

/** Types at the end of the first paragraph. */
const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);

// Three segments of one change each; session 1 holds segments 0 and 1, session 2 segment 2.
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 1, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 2, lastIndex: 2, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];

async function mount(sessions: readonly ReplaySession[], target: ReplayTarget | null = null): Promise<HTMLElement> {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, sessions, target })));
  return host;
}
// jsdom has neither; the window's sheet asks both when it follows the place written at. Both are taken away after each test.
beforeEach(() => {
  // A phone opens the chart by weeks; these tests walk the sessions.
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query !== "(max-width: 720px)" }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});
const shown = (host: HTMLElement) => host.querySelector("[role=status] b")!.textContent;
const pop = (host: HTMLElement) => host.querySelector<HTMLElement>(`[role=dialog][aria-label="${m.popTitle}"]`)!;
const choose = (select: HTMLSelectElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
/** A session's own play button, by its label in either state. */
const lane = (host: HTMLElement, n: number) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.getAttribute("aria-label") === m.lanePlay(n) || b.getAttribute("aria-label") === m.laneStop(n))!;
// ED-REPRODUKCIJA-RED: one session's row is shown at a time; its tab brings the row and moves the replay to its start.
const tab = (host: HTMLElement, n: number) =>
  [...host.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${m.sideSessionsTitle}"] button`)].find((b) => b.textContent === m.markerLabel(n))!;
const show = (host: HTMLElement, n: number) => act(() => tab(host, n).click());
/** The columns of the sessions in "Kako je rad nastao", on the page itself. */
const columns = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>("[data-made] button[aria-pressed]")];
const jumpSelect =(host: HTMLElement) => [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(m.jump))!.querySelector("select")!;

describe("N09Player mobile and desktop controls", () => {
  it("keeps the pause switch named when the compact layout hides its visible words", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 2 });
    const control = switchOf(openSettings(pop(host)), m.pauseAtMarks);
    const words = control.parentElement!.querySelector<HTMLElement>("span")!;
    expect(words.textContent).toBe(m.pauseAtMarks);
    words.style.display = "none";
    axe.setup(document);
    try { expect(axe.commons.text.accessibleText(control)).toBe(m.pauseAtMarks); }
    finally { axe.teardown(); }
    const before = control.checked;
    act(() => control.click());
    expect(control.checked).toBe(!before);
  });

  it("draws the recorded changes without inventing a session when sessions are absent", async () => {
    const host = await mount([], { kind: "step", index: 2 });
    expect(host.querySelector("[data-made]")).toBeNull();
    expect(host.querySelectorAll("#rl-paper rect")).toHaveLength(1);
    expect(host.querySelector("#rl-words")?.getAttribute("d")).toMatch(/^M/);
    expect(host.querySelector("#rp-marks")).toBeNull();
    // The window's own track: every change, no session named, none offered to be played alone.
    expect(pop(host).querySelectorAll("[data-rp-track] [data-tone]")).toHaveLength(3);
    expect(pop(host).querySelector("[data-rp-track]")!.textContent).toBe("");
    clickOn(pop(host).querySelector<HTMLButtonElement>("[data-rp-scope]")!);
    expect(pop(host).querySelector("#rp-scope")!.textContent).not.toContain("Sesija");
    closeSettings(pop(host).querySelector<HTMLElement>("#rp-scope")!);
    expect(rowButton(openMore(pop(host)), m.lanePlay(1))).toBeNull();
  });

  it("moves across the sessions from their columns and arrows, on the page and outside anything closed", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 1 });
    expect(host.querySelector("[data-made]")!.closest("[role=dialog], [hidden], details")).toBeNull();
    // R-201: a view made from the record says so.
    expect(host.querySelector("[data-record-limits]")!.textContent).toContain(madeMessages.derived);
    expect(columns(host).map((c) => c.getAttribute("aria-pressed"))).toEqual(["true", "false"]);
    expect(columns(host)[0]!.textContent).toContain("Sesija 1 od 2, 14. 10.");
    clickOn(columns(host)[1]!);
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    expect(columns(host).map((c) => c.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    const arrow = (name: string) => host.querySelector<HTMLButtonElement>(`[data-session-panel] button[aria-label="${name}"]`)!;
    expect(arrow(madeMessages.next).disabled).toBe(true);
    clickOn(arrow(madeMessages.previous));
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    expect(arrow(madeMessages.previous).disabled).toBe(true);
    // The line of all changes with its marks stays reachable under the sessions.
    expect(host.querySelector("#rp-timeline")!.closest("section")!.querySelector("#rl-paper")).not.toBeNull();
  });

  it("says a move on the page's timeline outside anything closed, and opens the window at that change", async () => {
    const host = await mount(SESSIONS);
    const fold = host.querySelector("#rp-timeline")!.closest("section")!;
    clickOn(columns(host)[1]!);
    const said = host.querySelector("[data-said]")!;
    expect(said.textContent).toBe(m.sliderValue(3, 3));
    expect(said.closest("[hidden], details")).toBeNull();
    expect(pop(host).hidden).toBe(true);
    const openHere = [...fold.querySelectorAll("button")].find((b) => b.textContent === tm.timelineOpen(3))!;
    clickOn(openHere);
    expect(pop(host).hidden).toBe(false);
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    act(() => pop(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.popClose}"]`)!.click());
    expect(pop(host).hidden).toBe(true);
    expect(document.activeElement).toBe(openHere);
  });

  it("keeps a single-step last session reachable and changes the scope in the open window", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 1 });
    const deck = pop(host);
    const bands = host.querySelectorAll("#rl-paper rect");
    expect(bands).toHaveLength(2);
    expect(Number(bands[1]!.getAttribute("width"))).toBeGreaterThan(2);
    const scope = deck.querySelector<HTMLButtonElement>("[data-rp-scope]")!;
    pickScope(deck, tm.scopeParagraph);
    expect(scope.textContent).toBe(m.scopeChip(1));
    expect(scope.getAttribute("aria-label")).toBe(tm.scopeLabel(m.scopeChip(1)));
    expect(deck.hidden).toBe(false);
    expect(document.activeElement).toBe(scope);
    pickScope(deck, m.scopeChipWhole);
    expect(scope.textContent).toBe(m.scopeChipWhole);
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    // The last session, one change long: reached by its row under the track, played alone from "Ostalo".
    act(() => [...deck.querySelectorAll<HTMLButtonElement>("#rp-lanes button")].at(-1)!.click());
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    clickOn(rowButton(openMore(deck), m.lanePlay(2))!);
    expect(scope.textContent).toBe(m.markerLabel(2));
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    pickScope(deck, m.scopeChipWhole);
    expect(deck.querySelector("[data-play]")?.getAttribute("aria-pressed")).toBe("false");
  });

  it("shows the previous snapshot on mobile and clears it on a seek", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 2 });
    const deck = pop(host);
    // On the change's own row in "Tijek pisanja", which the phone's row opens as a drawer.
    const peek = () => deck.querySelector<HTMLButtonElement>(`[data-rp-drawer] li [aria-label="${pm.beforeLabel}"], [data-rp-drawer] li [aria-label="${pm.afterLabel}"]`)!;
    const sheet = () => deck.querySelector("[role=document]")!.textContent;
    expect(sheet()).toContain("Druga.");
    act(() => peek().click());
    expect(peek().getAttribute("aria-pressed")).toBe("true");
    expect(sheet()).toContain("Prva.");
    expect(sheet()).not.toContain("Druga.");
    act(() => deck.querySelector<HTMLButtonElement>(`button[aria-label="${m.stepForward}"]`)!.click());
    expect(sheet()).toContain("Treća.");
    expect(peek().getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the pause preference of the settings between openings and restores focus on close", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 2 });
    const deck = pop(host);
    const open = deck.querySelector<HTMLButtonElement>(`button[aria-label="${m.options}"]`)!;
    let modal = openSettings(deck);
    const before = switchOf(modal, m.pauseAtMarks).checked;
    act(() => switchOf(modal, m.pauseAtMarks).click());
    closeSettings(modal);
    expect(deck.querySelector("[data-rp-dialog]")).toBeNull();
    expect(document.activeElement).toBe(open);
    modal = openSettings(deck);
    expect(switchOf(modal, m.pauseAtMarks).checked).toBe(!before);
  });
});

describe("N09Player entry points", () => {
  it("opens paused at the requested session, with keyboard focus in the window", async () => {
    const host = await mount(SESSIONS, { kind: "session", at: SESSIONS[0]!.startedAt });
    expect(pop(host).hidden).toBe(false);
    expect(pop(host).contains(document.activeElement)).toBe(true);
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    expect(pop(host).textContent).not.toContain(m.sessionApproximation);
    act(() => [...pop(host).querySelectorAll("button")].find((b) => b.textContent === m.popClose)!.click());
    expect(pop(host).hidden).toBe(true);
    expect(document.activeElement?.textContent).toBe(m.popOpen);
  });

  it("labels a place as a jump to the session, not a particular keystroke", async () => {
    const host = await mount(SESSIONS, { kind: "place", at: "2026-10-14T09:05:00.000Z" });
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    expect(pop(host).textContent).toContain(m.sessionApproximation);
  });

  it("falls back to the full record when a target is missing", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 4 });
    expect(pop(host).hidden).toBe(true);
    expect(host.textContent).toContain(m.targetMissing);
    expect(shown(host)).toBe(m.sliderValue(3, 3));
  });

  it("opens paused at the final verified change of the saved revision", async () => {
    const r = await buildRecordV3([[append(" Prva."), append(" Druga.")], [append(" Treća.")]]);
    const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    if (!player.ok) throw new Error(player.reason);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(N09Player, { player, target: { kind: "revision", revision: 1 } })));
    expect(pop(host).hidden).toBe(false);
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    expect(pop(host).querySelector("[data-play]")?.getAttribute("aria-pressed")).toBe("false");
    expect(pop(host).querySelector('[role="document"]')?.textContent).toContain("Druga.");
    expect(pop(host).querySelector('[role="document"]')?.textContent).not.toContain("Treća.");
  });

  it("displays the selected step and gives focus back to the phone's change row after a jump", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 2 });
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    const phone = pop(host).querySelector<HTMLButtonElement>("button[data-rp-mobile-row]")!;
    act(() => phone.click());
    const drawer = pop(host).querySelector<HTMLElement>("[data-rp-drawer][data-open]")!;
    expect(drawer.contains(document.activeElement)).toBe(true);
    act(() => drawer.querySelector<HTMLButtonElement>("button[aria-current=step]")!.click());
    expect(drawer.hasAttribute("data-open")).toBe(false);
    expect(document.activeElement).toBe(phone);
  });

  it("jumps from a sentence to its recorded paragraph change", async () => {
    const host = await mount(SESSIONS, { kind: "step", index: 3 });
    act(() => pop(host).querySelector<HTMLElement>("[data-open-paragraph]")!.click());
    const dialog = pop(host).querySelector<HTMLElement>("#rp-paragraph")!;
    const button = (name: string) => [...dialog.querySelectorAll("button")].find((b) => b.textContent === name)!;
    act(() => button(dm.sentenceTitle).click());
    const select = dialog.querySelector<HTMLSelectElement>("select")!;
    const second = [...select.options].find((option) => option.textContent?.includes("Druga."))!;
    choose(select, second.value);
    act(() => button(dm.sentenceJump(2)).click());
    expect(pop(host).querySelector("#rp-paragraph")).toBeNull();
    expect(shown(host)).toBe(m.sliderValue(2, 3));
  });

  it("uses only changes naming the linked paragraph, including one since removed", () => {
    const changes = [{ index: 1, segment: 0, blockIds: ["a"] }, { index: 2, segment: 1, blockIds: ["a", "removed"] }];
    expect(replayStart({ kind: "paragraph", id: "removed" }, changes, [])).toEqual({ index: 2, paragraph: "removed" });
    expect(replayStart({ kind: "paragraph", id: "unknown" }, changes, [])).toBeNull();
    expect(replayStart({ kind: "step", index: 0 }, [], [])).toBeNull();
  });
});

describe("N09Player sessions", () => {
  it("keeps the unavailable jump and its note for a record with no sessions", async () => {
    const host = await mount([]);
    expect(jumpSelect(host).disabled).toBe(true);
    expect(host.textContent).toContain(m.jumpNote);
    expect(host.querySelector("#replay-sessions")).toBeNull();
    expect(host.querySelector("datalist")).toBeNull();
    expect(host.textContent).not.toContain("Poslužitelj je primio zapis");
  });

  it("lists the sessions with date, length and changes, and marks their starts on the slider", async () => {
    const host = await mount(SESSIONS);
    expect(jumpSelect(host).disabled).toBe(false);
    expect(host.textContent).not.toContain(m.jumpNote);
    const list = host.querySelector("#replay-sessions")!.closest("section")!.textContent!;
    expect(list).toContain("Sesija 1: 14. 10. 2026., oko 41 min, promjene 1 do 2");
    expect(list).toContain("Sesija 2: 15. 10. 2026., oko 28 min, promjena 3");
    expect([...host.querySelectorAll("datalist option")].map((o) => [o.getAttribute("value"), o.getAttribute("label")])).toEqual([["0", "Sesija 1"], ["2", "Sesija 2"]]);
    expect(host.textContent).toContain(m.markersNote("Sesija 1 (1), Sesija 2 (3)"));
  });

  it("says up to when the server received the record, from the last session (R-132)", async () => {
    const host = await mount(SESSIONS);
    expect(host.querySelector("[data-record-limits]")!.textContent).toContain("Poslužitelj je primio zapis do 15. listopada 2026. u 10:30.");
    expect(host.textContent).not.toContain("potpun do");
  });

  it("jumps to the start of a session and keeps playing the whole work", async () => {
    const host = await mount(SESSIONS);
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    choose(jumpSelect(host), "1");
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    const goTo2 = [...host.querySelectorAll("button")].find((b) => b.textContent === m.sessionGo(2))!;
    act(() => goTo2.click());
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    expect(host.querySelector<HTMLInputElement>("#rp-r")!.max).toBe("2");
  });

  it("keeps the session's own card and button while that session waits before its first change", async () => {
    vi.useFakeTimers();
    try {
      const host = await mount(SESSIONS);
      act(() => lane(host, 2).click());
      // The replay stands one step before session 2's first change, which is session 1's last one.
      expect(shown(host)).toBe(m.sliderValue(2, 3));
      expect(tab(host, 2).getAttribute("aria-current")).toBe("true");
      expect(tab(host, 1).getAttribute("aria-current")).toBeNull();
      expect(lane(host, 2).getAttribute("aria-label")).toBe(m.laneStop(2));
      expect(lane(host, 1)).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it("plays one session alone from its own button: playback stops at the session's edge and the slider stays the whole work's", async () => {
    vi.useFakeTimers();
    try {
      const host = await mount(SESSIONS);
      const range = () => host.querySelector<HTMLInputElement>("#rp-r")!;
      // The work opens on its last change, in session 2: that session's row and button are the ones shown.
      expect(tab(host, 2).getAttribute("aria-current")).toBe("true");
      expect(lane(host, 2).getAttribute("aria-label")).toBe(m.lanePlay(2));
      expect(lane(host, 1)).toBeUndefined();
      show(host, 1);
      expect(tab(host, 1).getAttribute("aria-current")).toBe("true");
      expect(lane(host, 1).getAttribute("aria-label")).toBe(m.lanePlay(1));
      expect(lane(host, 2)).toBeUndefined();
      expect(pop(host).hidden).toBe(true);
      act(() => lane(host, 1).click());
      // Session details have their own inline playback.
      expect(pop(host).hidden).toBe(true);
      // Session 1 alone, from the sheet before its first change (ED-REPRODUKCIJA-RED); its button now pauses, and the
      // slider still covers all three changes.
      expect(shown(host)).toBe(m.sliderValue(0, 3));
      expect([range().min, range().max]).toEqual(["0", "2"]);
      expect(lane(host, 1).getAttribute("aria-label")).toBe(m.laneStop(1));
      expect(tab(host, 2).getAttribute("aria-current")).toBeNull();
      // Pressed again it pauses where it is, and once more it goes on.
      act(() => lane(host, 1).click());
      expect(lane(host, 1).getAttribute("aria-label")).toBe(m.lanePlay(1));
      expect(shown(host)).toBe(m.sliderValue(0, 3));
      act(() => lane(host, 1).click());
      // After a short hold on the sheet before it, the session's first change comes.
      for (let i = 0; i < 10; i++) act(() => { vi.advanceTimersByTime(100); });
      expect(shown(host)).not.toBe(m.sliderValue(0, 3));
      // Left to run, it stops on the session's last change and never enters session 2.
      for (let i = 0; i < 40; i++) act(() => { vi.advanceTimersByTime(100); });
      expect(shown(host)).toBe(m.sliderValue(2, 3));
      expect(lane(host, 1).getAttribute("aria-label")).toBe(m.lanePlay(1));
      expect(range().max).toBe("2");
      // The keys are the whole work's: End goes to the work's last change, past the session that played alone.
      const bar = host.querySelector(`[role=group][aria-label="${m.controlsLabel}"]`)!;
      act(() => { bar.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true })); });
      expect(shown(host)).toBe(m.sliderValue(3, 3));
      // Another session's tab and button move to that session, and the first one no longer plays alone.
      show(host, 1);
      act(() => lane(host, 1).click());
      show(host, 2);
      act(() => lane(host, 2).click());
      // Session 2 is the third change alone; it starts from the sheet before it and then shows it.
      expect(shown(host)).toBe(m.sliderValue(2, 3));
      for (let i = 0; i < 20; i++) act(() => { vi.advanceTimersByTime(100); });
      expect(shown(host)).toBe(m.sliderValue(3, 3));
      expect(lane(host, 1)).toBeUndefined();
      show(host, 1);
      expect(lane(host, 1).getAttribute("aria-label")).toBe(m.lanePlay(1));
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the large play button for the whole work: after a session played alone it plays on through every session", async () => {
    vi.useFakeTimers();
    try {
      const host = await mount(SESSIONS);
      const big = host.querySelector<HTMLButtonElement>("[data-play]")!;
      show(host, 1);
      act(() => lane(host, 1).click());
      // The large button stops whatever plays, a session alone included.
      act(() => big.click());
      expect(lane(host, 1).getAttribute("aria-label")).toBe(m.lanePlay(1));
      expect(shown(host)).toBe(m.sliderValue(0, 3));
      // From the stop it plays the whole work: past the edge of session 1, to the last change.
      act(() => big.click());
      for (let i = 0; i < 50; i++) act(() => { vi.advanceTimersByTime(100); });
      expect(shown(host)).toBe(m.sliderValue(3, 3));
      expect(big.getAttribute("aria-pressed")).toBe("false");
      // Nothing in the bar speaks of one session, and the sessions card no longer narrows the replay.
      expect(host.querySelector("#replay-session")).toBeNull();
      expect(host.querySelector<HTMLInputElement>("#rp-r")!.max).toBe("2");
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the session and its pause control on the page", async () => {
    const host = await mount(SESSIONS);
    act(() => host.querySelector<HTMLButtonElement>('[aria-controls="rp-details"]')!.click());
    act(() => host.querySelector<HTMLElement>("#rp-details > details > summary")!.click());
    show(host, 1);
    const from = lane(host, 1);
    from.focus();
    act(() => from.click());
    expect(pop(host).hidden).toBe(true);
    expect(document.activeElement).toBe(from);
    expect(from.getAttribute("aria-label")).toBe(m.laneStop(1));
    act(() => from.click());
    expect(from.getAttribute("aria-label")).toBe(m.lanePlay(1));
  });

  it("says on the page the move a session's tab makes with the window closed", async () => {
    const host = await mount(SESSIONS);
    const said = () => host.querySelector("[data-said]")!;
    expect(said().getAttribute("aria-live")).toBe("polite");
    expect(said().closest("[role=dialog]")).toBeNull();
    expect(said().textContent).toBe("");
    show(host, 1);
    expect(pop(host).hidden).toBe(true);
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    expect(said().textContent).toBe(`${m.markerLabel(1)}, ${m.sliderValue(1, 3)}`);
    show(host, 2);
    expect(said().textContent).toBe(`${m.markerLabel(2)}, ${m.sliderValue(3, 3)}`);
    // The open window says its own moves: the page's line is then empty, and stays empty once the window is closed.
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === m.popOpen)!.click());
    expect(said().textContent).toBe("");
    act(() => [...pop(host).querySelectorAll("button")].find((b) => b.textContent === m.popClose)!.click());
    expect(said().textContent).toBe("");
  });

  it("moves to the start from the session heading without opening the window", async () => {
    const host = await mount(SESSIONS);
    act(() => host.querySelector<HTMLButtonElement>('[aria-controls="rp-details"]')?.click());
    const head = () => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(m.laneJump) === true)!;
    // The replay is brought to change 2, inside session 1, and the window is closed again.
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === m.previous)!.click());
    act(() => [...pop(host).querySelectorAll("button")].find((b) => b.textContent === m.popClose)!.click());
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    expect(pop(host).hidden).toBe(true);
    const from = head();
    expect(from.closest("[role=dialog]")).toBeNull();
    expect(from.textContent).toContain(m.markerLabel(1));
    from.focus();
    act(() => from.click());
    expect(pop(host).hidden).toBe(true);
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    expect(document.activeElement).toBe(head());
    });

  it("shows the totals with the sessions and keeps the cards under the sessions closed until opened", async () => {
    const host = await mount(SESSIONS);
    const totals = [...host.querySelectorAll("[data-made] header li")].map((li) => li.textContent?.replace(/\s/g, " "));
    expect(totals).toEqual(["2 dana", "2 sesije", "3 promjene", "1 h 09 min"]);
    const folds = [...host.querySelectorAll("details")];
    expect(folds.length).toBeGreaterThanOrEqual(3);
    expect(folds.every((d) => !d.open)).toBe(true);
    // Each closed card keeps its title in the summary and its content inside its section.
    for (const id of ["rp-timeline", "rp-more", "replay-scope", "replay-sessions"]) {
      const title = host.querySelector(`#${id}`)!;
      expect(title.closest("summary")).not.toBeNull();
      expect(title.closest("section")!.getAttribute("aria-labelledby")).toBe(id);
    }
    expect(host.querySelector("#rp-more")!.closest("section")!.contains(jumpSelect(host))).toBe(true);
    // Choosing one paragraph asks for its history, so that card comes open.
    const history = () => host.querySelector("#replay-history")!.closest("details")!;
    expect(history().open).toBe(false);
    const one = host.querySelector("#replay-scope")!.closest("section")!.querySelectorAll<HTMLElement>("[role=radio], button")[1]!;
    act(() => one.click());
    expect(history().open).toBe(true);
  });
});

it("pauses and resumes on the same touch button despite compatibility clicks", async () => {
  const host = await mount(SESSIONS, { kind: "step", index: 1 });
  const button = pop(host).querySelector<HTMLButtonElement>("[data-play]")!;
  const tap = () => {
    for (const type of ["pointerdown", "pointerup"]) {
      act(() => { button.dispatchEvent(Object.assign(new Event(type, { bubbles: true }), {
        pointerType: "touch", isPrimary: true, pointerId: 1, clientX: 0, clientY: 0,
      })); });
    }
    act(() => { button.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })); });
  };
  vi.useFakeTimers();
  try {
    tap();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    act(() => { vi.advanceTimersByTime(65); });
    tap();
    expect(button.getAttribute("aria-pressed")).toBe("false");
    const at = shown(host);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(shown(host)).toBe(at);
    tap();
    expect(button.getAttribute("aria-pressed")).toBe("true");
    act(() => { vi.advanceTimersByTime(65); });
    expect(shown(host)).not.toBe(at);
  } finally { vi.useRealTimers(); }
});

it("changes playback pace without seeking or restarting", async () => {
  const host = await mount(SESSIONS, { kind: "step", index: 1 });
  const settings = openSettings(pop(host));
  expect(settings.querySelector(`[role=group][aria-label="${tm.mode}"] [aria-pressed=true]`)!.textContent).toBe(m.modes.smart);
  closeSettings(settings);
  vi.useFakeTimers();
  try {
    setMode(pop(host), "steady");
    act(() => pop(host).querySelector<HTMLButtonElement>("[data-play]")!.click());
    act(() => { vi.advanceTimersByTime(20); });
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    setMode(pop(host), "brief");
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    // The settings are a dialog, so opening them pauses; playback goes on from the same change.
    act(() => pop(host).querySelector<HTMLButtonElement>("[data-play]")!.click());
    act(() => { vi.advanceTimersByTime(20); });
    expect(shown(host)).toBe(m.sliderValue(3, 3));
  } finally { vi.useRealTimers(); }
});

it("pauses when a column of a session is chosen and goes from session one to two and back", async () => {
  const host = await mount(SESSIONS, { kind: "step", index: 1 });
  const play = pop(host).querySelector<HTMLButtonElement>("[data-play]")!;
  act(() => play.click());
  expect(play.getAttribute("aria-pressed")).toBe("true");
  clickOn(columns(host)[1]!);
  expect(play.getAttribute("aria-pressed")).toBe("false");
  expect(shown(host)).toBe(m.sliderValue(3, 3));
  clickOn(columns(host)[0]!);
  expect(shown(host)).toBe(m.sliderValue(1, 3));
});

it("has one column and no way to another session when the work has only one", async () => {
  const host = await mount([{ ...SESSIONS[0]!, lastIndex: 2 }], { kind: "step", index: 1 });
  expect(columns(host)).toHaveLength(1);
  for (const name of [madeMessages.previous, madeMessages.next]) expect(host.querySelector<HTMLButtonElement>(`[data-session-panel] button[aria-label="${name}"]`)!.disabled).toBe(true);
});

it("scrolls a chart wider than its place to the session the replay stands in", async () => {
  const width = vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
  const left = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (this: HTMLElement) { return this.getAttribute("aria-pressed") === "true" ? 400 : 0; });
  try {
    const host = await mount(SESSIONS, { kind: "step", index: 3 });
    expect(columns(host)[1]!.parentElement!.parentElement!.scrollLeft).toBe(400);
  } finally { width.mockRestore(); left.mockRestore(); }
});

describe("session panel", () => {
  const panel = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-session-panel]")!;
  const play = (host: HTMLElement) => panel(host).querySelector<HTMLButtonElement>("button[aria-pressed]")!;
  const position = (host: HTMLElement) => panel(host).querySelector<HTMLInputElement>("input[type=range]")!;
  const sheet = (host: HTMLElement) => panel(host).querySelector("[data-work-scroll]")!.textContent;

  it("plays only the selected session and pauses when seeking or changing sessions", async () => {
    vi.useFakeTimers();
    try {
      const host = await mount(SESSIONS);
      expect(columns(host)).toHaveLength(2);
      expect(sheet(host)).toContain("Druga.");
      expect(sheet(host)).not.toContain("Treća.");
      clickOn(play(host));
      expect(pop(host).hidden).toBe(true);
      expect(play(host).getAttribute("aria-pressed")).toBe("true");
      expect(position(host).value).toBe("0");
      expect(sheet(host)).not.toContain("Prva.");
      const slider = position(host);
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(slider, slider.max);
        slider.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(play(host).getAttribute("aria-pressed")).toBe("false");
      expect(sheet(host)).toContain("Druga.");
      clickOn(play(host));
      clickOn(columns(host)[1]!);
      expect(play(host).getAttribute("aria-pressed")).toBe("false");
      expect(sheet(host)).toContain("Treća.");
      clickOn(play(host));
      expect(sheet(host)).toContain("Druga.");
      expect(sheet(host)).not.toContain("Treća.");
      act(() => { vi.advanceTimersByTime(1000); });
      expect(sheet(host)).toContain("Treća.");
      expect(play(host).getAttribute("aria-pressed")).toBe("false");
    } finally { vi.useRealTimers(); }
  });

  it("opens a listed change at its recorded position and returns focus to its button", async () => {
    const host = await mount([{ ...SESSIONS[0]!, lastIndex: 0 }, { ...SESSIONS[1]!, firstIndex: 1 }]);
    clickOn(columns(host)[1]!);
    clickOn([...panel(host).querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((b) => b.textContent?.includes(madeMessages.list))!);
    const from = panel(host).querySelector<HTMLButtonElement>('li button[title][aria-label$="promjena 2"]')!;
    expect(from.closest("li")!.textContent).toContain("Vrsta dokaza: opaženo.");
    clickOn(from);
    expect(pop(host).hidden).toBe(false);
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    clickOn(pop(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.popClose}"]`)!);
    expect(document.activeElement).toBe(from);
  });
});

it("opens only the selected sentence of a verified submission, paused at its first change", async () => {
  const built = await buildRecordV3([[append("Prva.")], [append(" Druga"), append(".")], [append(" Treća.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const target = { kind: "sentence", id: String(v3Start.firstChild!.attrs.nodeId), from: 6, to: 12, revision: 3 } as const;
  expect(sentenceStart(target, 3, player)?.portion.steps).toEqual([2, 3]);
  expect(sentenceStart(target, null, player)).toBeNull();
  expect(sentenceStart(target, 4, player)).toBeNull();
  expect(sentenceStart({ ...target, from: 7 }, 3, player)).toBeNull();
  expect(sentenceStart({ ...target, id: "other" }, 3, player)).toBeNull();
  expect(sentenceStart(target, 3, { ...player, end: "stopped" })).toBeNull();
  expect(sentenceStart(target, 3, { ...player, paragraphHistory: () => [{ entry: "gap", beforeIndex: 2, gap: "resumed" }] })).toBeNull();
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, target, submitted: 3 })));
  expect(pop(host).hidden).toBe(false);
  expect(shown(host)).toBe(m.sliderValue(2, 4));
  expect(pop(host).querySelector("[data-play]")?.getAttribute("aria-pressed")).toBe("false");
});

it.each(["student", "teacher"] as const)("never opens the live record for an invalid %s sentence link", (role) => {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  function Pin() {
    const entry = useReplayEntry("/work", role);
    return h("span", null, entry.submittedRevision ?? "live");
  }
  try {
    for (const [search, expected] of [["?recenica=p/0/4", "-1"], ["?recenica=p/0/4&predano=3&predano=4", "-1"],
      ["?recenica=p/3/2&predano=3", "-1"], ["?recenica=p/0/4&predano=3", "3"]] as const) {
      history.replaceState(null, "", search);
      act(() => root!.render(h(Pin)));
      expect(host.textContent).toBe(expected);
    }
  } finally { history.replaceState(null, "", "/"); }
});
