// @vitest-environment jsdom
// ED-REPRODUKCIJA-VIDEO C: the sessions' lines of words over the mounted player: a paste that ends a session played
// alone, the faculty's threshold of a large paste, and the keys over a line. Synthetic record: invented filler text only.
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
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

const PASTED = " Izmišljeni zalijepljeni odlomak.";
const PASTED_CHARS = [...PASTED].length;

/** Types at the end of the first paragraph. */
const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
/** The same, recorded as a paste. */
const paste = (value: string): V3Edit => Object.assign(append(value), { source: "paste" as const });

// Session 1 is the first segment and ends on a paste (change 2); session 2 is the second segment (change 3).
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 1, lastIndex: 1, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];

/** The same, recorded as a drop: it can be a move of the writer's own text. */
const drop = (value: string): V3Edit => Object.assign(append(value), { source: "drop" }) as unknown as V3Edit;

async function mount(pasteAbove?: number | null, put: (value: string) => V3Edit = paste): Promise<HTMLElement> {
  const r = await buildRecordV3([[append(" Prva."), put(PASTED)], [append(" Treća.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, sessions: SESSIONS, ...(pasteAbove === undefined ? {} : { pasteAbove }) })));
  return host;
}
const shown = (host: HTMLElement) => host.querySelector("[role=status] b")!.textContent;
const lane = (host: HTMLElement, n: number) =>
  [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.getAttribute("aria-label") === m.lanePlay(n) || b.getAttribute("aria-label") === m.laneStop(n))!;
const words = (host: HTMLElement, n: number) => host.querySelector<HTMLElement>(`[data-lane][aria-label="${m.laneWords(n)}"]`)!;
// Under act a state update renders, and sets the next timer, only when act ends: one tick per act.
const run = async () => { for (let i = 0; i < 40; i++) await act(async () => { await vi.advanceTimersByTimeAsync(200); }); };
/** Sends a key to an element; true when nobody took the key from the browser. */
const press = (el: Element, key: string): boolean => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  act(() => { el.dispatchEvent(event); });
  return !event.defaultPrevented;
};

describe("N09Player: a session played alone that ends on a mark", () => {
  it("stops on the paste at the session's end, and \"Nastavi\" plays on through the rest of the work", async () => {
    const host = await mount();
    vi.useFakeTimers();
    act(() => lane(host, 1).click());
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    await run();
    // The session's last change is a paste: playback stops there with the mark's card, "Nastavi" focused.
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-pressed")).toBe("false");
    expect(host.querySelector(`[aria-label="${m.sideLabel}"] section`)!.textContent).toContain(m.eventPaste);
    expect(document.activeElement?.textContent).toBe(m.eventGo);
    // One press goes on past the session's edge, to the work's last change.
    act(() => (document.activeElement as HTMLButtonElement).click());
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-pressed")).toBe("true");
    await run();
    expect(shown(host)).toBe(m.sliderValue(3, 3));
    expect(lane(host, 1).getAttribute("aria-label")).toBe(m.lanePlay(1));
  });
});

describe("N09Player: the threshold of a large paste", () => {
  const big = (host: HTMLElement) => [...words(host, 1).querySelectorAll("[data-big]")].map((el) => el.textContent!.trim());
  const key = (host: HTMLElement) => host.querySelector("[data-key=paste-big]");

  it("sets apart a paste of more characters than the threshold given, and names the threshold in the legend", async () => {
    const host = await mount(PASTED_CHARS - 1);
    expect(big(host)).toEqual([PASTED.trim()]);
    expect(key(host)!.textContent).toContain(m.lanesPastedBig(PASTED_CHARS - 1));
    expect(m.lanesPastedBig(200)).toBe("više od 200 znakova odjednom");
  });

  it("does not set apart a paste of exactly the threshold", async () => {
    const host = await mount(PASTED_CHARS);
    expect(big(host)).toEqual([]);
    expect(key(host)!.textContent).toContain(m.lanesPastedBig(PASTED_CHARS));
    // The paste itself is still shown as pasted.
    expect(words(host, 1).querySelector("mark")!.textContent).toContain(PASTED.trim());
  });

  it("does not set apart a drop of more characters than the threshold: the summary counts pastes only", async () => {
    const host = await mount(PASTED_CHARS - 1, drop);
    expect(big(host)).toEqual([]);
    // The drop is still shown as text put in, without the large-paste colour.
    expect(words(host, 1).querySelector("mark")!.textContent).toContain(PASTED.trim());
  });

  it("sets nothing apart and shows no legend of it when no threshold was read", async () => {
    for (const above of [undefined, null]) {
      const host = await mount(above);
      expect(big(host)).toEqual([]);
      expect(key(host)).toBeNull();
      act(() => root?.unmount());
      root = null;
    }
  });
});

describe("N09Player: the keys over a session's line of words", () => {
  it("leaves the sideways arrows to the line, so it slides by keyboard and the replay stays", async () => {
    const host = await mount();
    const bar = host.querySelector(`[role=group][aria-label="${m.controlsLabel}"]`)!;
    expect(press(bar, "Home")).toBe(false);
    expect(shown(host)).toBe(m.sliderValue(1, 3));
    const line = words(host, 2);
    expect(line.tabIndex).toBe(0);
    for (const arrow of ["ArrowRight", "ArrowLeft"]) {
      expect(press(line, arrow)).toBe(true);
      expect(shown(host)).toBe(m.sliderValue(1, 3));
    }
    // Anywhere else the same key still moves the replay.
    expect(press(bar, "ArrowRight")).toBe(false);
    expect(shown(host)).toBe(m.sliderValue(2, 3));
    // The other keys work from the line too.
    expect(press(line, "End")).toBe(false);
    expect(shown(host)).toBe(m.sliderValue(3, 3));
  });
});
