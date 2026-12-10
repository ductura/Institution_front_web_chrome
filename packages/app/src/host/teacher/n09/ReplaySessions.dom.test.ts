// @vitest-environment jsdom
// N-09 sessions over the mounted player (REPRO-SESIJE-WEB). Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { N09Player } from "./ReplayPage";
import { n09Messages as m } from "./messages.hr";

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

async function mount(sessions: readonly ReplaySession[]): Promise<HTMLElement> {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")], [append(" Treća.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, sessions })));
  return host;
}
const shown = (host: HTMLElement) => host.querySelector("[role=status] b")!.textContent;
const choose = (select: HTMLSelectElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
  select.dispatchEvent(new Event("change", { bubbles: true }));
});
/** The control of the sessions card (the paragraph scope has a "whole work" option of its own). */
const inSessions = (host: HTMLElement, label: string) =>
  [...host.querySelector("#replay-sessions")!.closest("section")!.querySelectorAll<HTMLElement>("[role=radio], button")].find((b) => b.textContent === label)!;
const jumpSelect = (host: HTMLElement) => [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(m.jump))!.querySelector("select")!;

describe("N09Player sessions", () => {
  it("keeps the unavailable jump and its note for a record with no sessions", async () => {
    const host = await mount([]);
    expect(jumpSelect(host).disabled).toBe(true);
    expect(host.textContent).toContain(m.jumpNote);
    expect(host.querySelector("#replay-sessions")).toBeNull();
    expect(host.querySelector("datalist")).toBeNull();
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

  it("jumps to the start of a session and keeps playing the whole work", async () => {
    const host = await mount(SESSIONS);
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    choose(jumpSelect(host), "1");
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    const goTo2 = [...host.querySelectorAll("button")].find((b) => b.textContent === m.sessionGo(2))!;
    act(() => goTo2.click());
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    expect(host.textContent).not.toContain(m.sessionOnlyNote(2));
  });

  it("plays one session alone: the steps and the slider stop at its edges", async () => {
    const host = await mount(SESSIONS);
    act(() => inSessions(host, m.playOne).click());
    // The change shown was in session 2, so that session is played.
    expect(host.textContent).toContain(m.sessionOnlyNote(2));
    const range = host.querySelector<HTMLInputElement>("#rp-r")!;
    expect([range.min, range.max]).toEqual(["0", "0"]);
    choose(host.querySelector<HTMLSelectElement>("#replay-session")!, "1");
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    expect(host.querySelector<HTMLInputElement>("#rp-r")!.max).toBe("1");
    const region = host.querySelector("[role=group]")!;
    act(() => { region.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true, cancelable: true })); });
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    act(() => inSessions(host, m.playWhole).click());
    expect(host.textContent).not.toContain(m.sessionOnlyNote(1));
    expect(host.querySelector<HTMLInputElement>("#rp-r")!.max).toBe("2");
  });

  it("gives each session its own play button: it starts that session alone, pauses it, and the bar leads back to the whole work", async () => {
    vi.useFakeTimers();
    try {
      const host = await mount(SESSIONS);
      const lane = (n: number) => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.getAttribute("aria-label") === m.lanePlay(n) || b.getAttribute("aria-label") === m.laneStop(n))!;
      expect(lane(1).getAttribute("aria-label")).toBe(m.lanePlay(1));
      expect(lane(2).getAttribute("aria-label")).toBe(m.lanePlay(2));
      act(() => lane(1).click());
      // Session 1 alone, from its first change, and its button now pauses.
      expect(shown(host)).toBe(m.sliderValue(1, 3));
      expect(host.querySelector<HTMLInputElement>("#rp-r")!.max).toBe("1");
      expect(lane(1).getAttribute("aria-label")).toBe(m.laneStop(1));
      expect(lane(2).getAttribute("aria-label")).toBe(m.lanePlay(2));
      act(() => lane(1).click());
      expect(lane(1).getAttribute("aria-label")).toBe(m.lanePlay(1));
      expect(shown(host)).toBe(m.sliderValue(1, 3));
      // The note and the way back stand in the bar, outside the folded cards.
      const bar = host.querySelector(`[role=group][aria-label="${m.controlsLabel}"]`)!;
      expect(bar.textContent).toContain(m.sessionOnlyNote(1));
      const back = [...bar.querySelectorAll("button")].find((b) => b.textContent === m.playWhole)!;
      act(() => back.click());
      expect(host.textContent).not.toContain(m.sessionOnlyNote(1));
      expect(host.querySelector<HTMLInputElement>("#rp-r")!.max).toBe("2");
      // Another session's button moves to that session.
      act(() => lane(2).click());
      expect(shown(host)).toBe(m.sliderValue(3, 3));
      expect(bar.textContent).toContain(m.sessionOnlyNote(2));
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows the totals in the bar and keeps the cards under the sessions closed until opened", async () => {
    const host = await mount(SESSIONS);
    const bar = host.querySelector(`[role=group][aria-label="${m.controlsLabel}"]`)!;
    expect(bar.textContent).toContain(`2${m.totalsSessions(2)}`);
    expect(bar.textContent).toContain(`3${m.totalsChanges(3)}`);
    const folds = [...host.querySelectorAll("details")];
    expect(folds.length).toBeGreaterThanOrEqual(3);
    expect(folds.every((d) => !d.open)).toBe(true);
    // Each closed card keeps its title in the summary and its content inside its section.
    for (const id of ["rp-more", "replay-scope", "replay-sessions"]) {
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
