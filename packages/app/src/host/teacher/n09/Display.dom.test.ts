// @vitest-environment jsdom
// REP-5: how the replay window is shown: the settings rows (paper, text size, tint), "Izgled" of the app, "Samo tekst", the pill that brings the sheet back,
// the paragraph's own changes, and the phone's change row with its drawer. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { N09Player } from "./ReplayPage";
import { displayMessages as dm } from "./display.messages.hr";
import type { ReplayTarget } from "./entry";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";
import { closeSettings, openSettings, switchOf } from "./settings.fixture";

const DISPLAY_KEY = "ductura.replay.display";
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/replay", async (original) => ({ ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(() => new Promise(() => {})) }));

let root: Root | null = null;
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
  try { window.localStorage.removeItem(DISPLAY_KEY); } catch { /* none */ }
});

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 1, lastIndex: 1, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];

async function mount(): Promise<HTMLElement> {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")]]);
  const built = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!built.ok) throw new Error(built.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player: built, sessions: SESSIONS })));
  return host;
}
const byText = (within: ParentNode, text: string) => [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(text))!;
const win = (host: HTMLElement) => host.querySelector<HTMLElement>(`[role=dialog][aria-label="${m.popTitle}"]`)!;
const open = (host: HTMLElement) => act(() => byText(host, m.popOpen).click());
const look = (host: HTMLElement) => win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.barLook}"]`)!;
const press = (target: Element, key: string) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  act(() => { target.dispatchEvent(event); });
  return event;
};
const stage = (host: HTMLElement) => win(host).querySelector<HTMLElement>("[style*='--tz']")!;

describe("N09Player: how the window is shown", () => {
  const pick = (settings: HTMLElement, group: string, text: string) =>
    [...settings.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${group}"] button`)].find((b) => b.textContent === text)!;

  it("changes the paper, the size and the tint in the settings rows", async () => {
    const host = await mount();
    open(host);
    const settings = openSettings(win(host));
    expect(settings.getAttribute("role")).toBe("dialog");
    expect(settings.textContent).not.toContain("·");
    const tint = switchOf(settings, dm.tint);
    expect(tint.checked).toBe(true);
    expect(win(host).dataset.tint).toBe("on");
    act(() => tint.click());
    expect(win(host).dataset.tint).toBeUndefined();
    expect(JSON.parse(window.localStorage.getItem(DISPLAY_KEY)!).tint).toBe(false);
    act(() => tint.click());
    expect(win(host).dataset.tint).toBe("on");
    act(() => pick(settings, dm.lookSheet, dm.lookSheetDark).click());
    expect(pick(settings, dm.lookSheet, dm.lookSheetDark).getAttribute("aria-pressed")).toBe("true");
    expect(win(host).querySelector(".sheet")!.getAttribute("data-sheet-theme")).toBe("dark");
    act(() => pick(settings, dm.lookSize, dm.lookPercent(1.3)).click());
    expect(stage(host).style.getPropertyValue("--tz")).toBe("1.3");
    act(() => pick(settings, dm.lookSheet, dm.lookSheetLight).click());
    expect(win(host).querySelector(".sheet")!.getAttribute("data-sheet-theme")).toBe("light");
  });

  it("keeps the size in this browser and nothing it does not know", async () => {
    const host = await mount();
    open(host);
    const settings = openSettings(win(host));
    act(() => pick(settings, dm.lookSize, dm.lookPercent(0.9)).click());
    expect(JSON.parse(window.localStorage.getItem(DISPLAY_KEY)!)).toEqual({ zoom: 0.9 });
    // One choice of a row at a time, and it is the chosen one again when the player is opened anew.
    const chosen = (within: HTMLElement) => [...within.querySelectorAll(`[role=group][aria-label="${dm.lookSize}"] [aria-pressed=true]`)].map((b) => b.textContent);
    expect(chosen(settings)).toEqual([dm.lookPercent(0.9)]);
    act(() => root!.unmount()); root = null; document.body.innerHTML = "";
    const again = await mount();
    open(again);
    expect(chosen(openSettings(win(again)))).toEqual([dm.lookPercent(0.9)]);
    expect(stage(again).style.getPropertyValue("--tz")).toBe("0.9");
  });

  it("starts from the stored choice, also when an older one holds a frame and a palette", async () => {
    window.localStorage.setItem(DISPLAY_KEY, JSON.stringify({ frame: "light", palette: "forest", zoom: 1.15 }));
    const host = await mount();
    expect(win(host).dataset.frame).toBeUndefined();
    expect(win(host).dataset.palette).toBeUndefined();
    expect(stage(host).style.getPropertyValue("--tz")).toBe("1.15");
  });

  it.each(["light", "dark"])("has the same text and controls in the app's %s theme, before and after it is opened again", async (theme) => {
    const seen = async () => {
      const host = await mount();
      open(host);
      act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
      const now = {
        text: win(host).querySelector("[role=document]")!.textContent,
        controls: [...win(host).querySelectorAll<HTMLButtonElement>("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent),
      };
      act(() => root!.unmount()); root = null; document.body.innerHTML = "";
      return now;
    };
    const before = await seen();
    document.documentElement.dataset.theme = theme;
    try {
      expect(await seen()).toEqual(before);
      expect(await seen()).toEqual(before);
    } finally { delete document.documentElement.dataset.theme; }
  });

  it("opens the app's own display settings from \"Izgled\", in the bar and in the settings, and pauses", async () => {
    const asked = vi.fn();
    window.addEventListener("ductura:appearance", asked);
    try {
      const host = await mount();
      open(host);
      expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("true");
      act(() => look(host).click());
      expect(asked).toHaveBeenCalledTimes(1);
      expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("false");
      expect(win(host).querySelector("[data-rp-dialog]")).toBeNull();
      const settings = openSettings(win(host));
      act(() => settings.querySelector<HTMLButtonElement>(`button[aria-label="${tm.look}, ${tm.open}"]`)!.click());
      expect(asked).toHaveBeenCalledTimes(2);
      expect(win(host).querySelector("#rp-legend")).toBeNull();
    } finally { window.removeEventListener("ductura:appearance", asked); }
  });

  it("leaves Escape and Tab to the app's settings while they lie over the window", async () => {
    const host = await mount();
    open(host);
    document.documentElement.dataset.appearanceOpen = "true";
    try {
      await act(async () => { await Promise.resolve(); });
      expect(win(host).getAttribute("aria-modal")).toBeNull();
      expect(press(look(host), "Escape").defaultPrevented).toBe(false);
      expect(press(look(host), "Tab").defaultPrevented).toBe(false);
      expect(win(host).hidden).toBe(false);
    } finally { delete document.documentElement.dataset.appearanceOpen; }
    await act(async () => { await Promise.resolve(); });
    expect(win(host).getAttribute("aria-modal")).toBe("true");
    press(look(host), "Escape");
    expect(win(host).hidden).toBe(true);
  });

  it("closes the settings with Escape and leaves the window open, and gives the focus back to the button", async () => {
    const host = await mount();
    open(host);
    const button = win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.options}"]`)!;
    button.focus();
    const settings = openSettings(win(host));
    expect(settings.contains(document.activeElement)).toBe(true);
    press(document.activeElement!, "Escape");
    expect(win(host).querySelector("#rp-legend")).toBeNull();
    expect(win(host).hidden).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it("keeps Tab inside the settings while they are open", async () => {
    const host = await mount();
    open(host);
    const settings = openSettings(win(host));
    const stops = [...settings.querySelectorAll<HTMLElement>("button:not(:disabled), input, select")];
    const last = stops[stops.length - 1]!;
    last.focus();
    expect(press(last, "Tab").defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(stops[0]);
  });
});

describe("N09Player: Samo tekst", () => {
  it("hides the panel with the button and with F, says that it is on, and Escape returns before it closes", async () => {
    const host = await mount();
    open(host);
    const toggle = win(host).querySelector<HTMLButtonElement>(`button[aria-pressed][aria-label="${m.barTextOnly}"]`)!;
    expect(win(host).dataset.textOnly).toBeUndefined();
    act(() => toggle.click());
    expect(win(host).dataset.textOnly).toBe("on");
    expect(toggle.textContent).toContain(m.barTextOnly);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    act(() => toggle.click());
    expect(win(host).dataset.textOnly).toBeUndefined();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    const close = byText(win(host), m.popClose);
    close.focus();
    press(close, "f");
    expect(win(host).dataset.textOnly).toBe("on");
    press(close, "Escape");
    expect(win(host).dataset.textOnly).toBeUndefined();
    expect(win(host).hidden).toBe(false);
    press(close, "F");
    expect(win(host).dataset.textOnly).toBe("on");
    press(close, "F");
    expect(win(host).dataset.textOnly).toBeUndefined();
    press(close, "Escape");
    expect(win(host).hidden).toBe(true);
  });
});

describe("N09Player: the pill that follows the change", () => {
  it("shows when the sheet is scrolled by hand while it plays, and brings it back when pressed", async () => {
    const host = await mount();
    open(host);
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("true");
    expect(byText(win(host), dm.follow)).toBeUndefined();
    act(() => { stage(host).dispatchEvent(new Event("wheel", { bubbles: true })); });
    const pill = byText(win(host), dm.follow);
    expect(pill).toBeDefined();
    expect(pill.textContent).not.toContain("·");
    act(() => pill.click());
    expect(byText(win(host), dm.follow)).toBeUndefined();
    act(() => { stage(host).dispatchEvent(new Event("touchmove", { bubbles: true })); });
    expect(byText(win(host), dm.follow)).toBeDefined();
    // Stopped, the sheet is the reader's again and there is nothing to follow.
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    expect(byText(win(host), dm.follow)).toBeUndefined();
  });

  it("does not show while it is stopped", async () => {
    const host = await mount();
    open(host);
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    act(() => { stage(host).dispatchEvent(new Event("wheel", { bubbles: true })); });
    expect(byText(win(host), dm.follow)).toBeUndefined();
  });
});

describe("N09Player: a paragraph's own changes", () => {
  const paragraphs = (host: HTMLElement) => [...win(host).querySelectorAll<HTMLElement>("[data-open-paragraph]")];

  it("makes each paragraph a stop that opens its changes with a click or Enter", async () => {
    const host = await mount();
    open(host);
    const [first] = paragraphs(host);
    expect(first).toBeDefined();
    expect(first!.tabIndex).toBe(0);
    first!.focus(); // a browser focuses a stop it is clicked on; jsdom does not
    act(() => first!.click());
    const dialog = win(host).querySelector<HTMLElement>("#rp-paragraph")!;
    expect(dialog.querySelector("h2")!.textContent).toBe(dm.paragraphTitle(1));
    expect(dialog.textContent).not.toContain("·");
    act(() => byText(dialog, dm.dialogClose).click());
    expect(win(host).querySelector("#rp-paragraph")).toBeNull();
    expect(document.activeElement).toBe(first);
    first!.focus();
    press(first!, "Enter");
    expect(win(host).querySelector("#rp-paragraph")).not.toBeNull();
  });

  it("replays only that paragraph, lists its changes, jumps to one and goes back to the whole work", async () => {
    const host = await mount();
    open(host);
    act(() => paragraphs(host)[0]!.click());
    let dialog = win(host).querySelector<HTMLElement>("#rp-paragraph")!;
    expect(dialog.querySelectorAll("li button").length).toBeGreaterThan(0);
    act(() => byText(dialog, dm.paragraphOnly).click());
    expect(win(host).querySelector("#rp-paragraph")).toBeNull();
    expect(host.querySelector<HTMLSelectElement>("#replay-paragraph")!.disabled).toBe(false);
    act(() => paragraphs(host)[0]!.click());
    dialog = win(host).querySelector<HTMLElement>("#rp-paragraph")!;
    expect(byText(dialog, dm.paragraphOnly)).toBeUndefined();
    act(() => dialog.querySelector<HTMLButtonElement>("li button")!.click());
    expect(win(host).querySelector("#rp-paragraph")).toBeNull();
    act(() => paragraphs(host)[0]!.click());
    act(() => byText(win(host).querySelector<HTMLElement>("#rp-paragraph")!, dm.paragraphWhole).click());
    expect(host.querySelector<HTMLSelectElement>("#replay-paragraph")!.disabled).toBe(true);
  });

  it("keeps the keys of the window out of a dialog that is open", async () => {
    const host = await mount();
    open(host);
    act(() => paragraphs(host)[0]!.click());
    const dialog = win(host).querySelector<HTMLElement>("#rp-paragraph")!;
    const before = win(host).querySelector("[role=status] b")!.textContent;
    const event = press(dialog.querySelector("button")!, "ArrowRight");
    expect(win(host).querySelector("[role=status] b")!.textContent).toBe(before);
    expect(event.defaultPrevented).toBe(false);
  });
});

describe("N09Player: the phone's change row and the drawer", () => {
  it("shows the change row with its kind and opens \"Tijek pisanja\" as a drawer that Escape closes", async () => {
    const host = await mount();
    open(host);
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    act(() => win(host).querySelector<HTMLButtonElement>(`button[aria-label="${m.stepForward}"]`)!.click());
    const row = win(host).querySelector<HTMLElement>("[data-rp-mobile-row]")!;
    expect(row).not.toBeNull();
    expect(row.textContent).not.toContain("·");
    expect(row.textContent).toContain(km.title.type);
    expect(row.textContent).toMatch(/odlomak \d+, \d+ od \d+/i);
    expect(win(host).querySelector("[data-rp-drawer][data-open]")).toBeNull();
    act(() => row.querySelector("button")!.click());
    expect(win(host).querySelector("[data-rp-drawer][data-open]")).not.toBeNull();
    expect(byText(win(host), dm.drawerClose)).toBeDefined();
    press(byText(win(host), dm.drawerClose), "Escape");
    expect(win(host).querySelector("[data-rp-drawer][data-open]")).toBeNull();
    expect(win(host).hidden).toBe(false);
    expect(document.activeElement).toBe(row.querySelector("button"));
  });

  it.each(["button", "Escape"])("returns focus to the icon launcher when the drawer closes by %s", async (closeBy) => {
    const host = await mount();
    open(host);
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    const launcher = win(host).querySelector<HTMLButtonElement>(`[data-rp-mobile-row] button[aria-label="${dm.drawerOpen}"]`)!;
    act(() => launcher.click());
    const close = byText(win(host), dm.drawerClose);
    expect(document.activeElement).toBe(close);
    if (closeBy === "Escape") press(close, "Escape");
    else act(() => close.click());
    expect(win(host).querySelector("[data-rp-drawer][data-open]")).toBeNull();
    expect(document.activeElement).toBe(launcher);
    expect(win(host).hidden).toBe(false);
  });

  it("says the start before the first change", async () => {
    const host = await mount();
    open(host);
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    expect(win(host).querySelector("[data-rp-mobile-row]")!.textContent).toContain(dm.rowStart);
  });
});

// REPRODUKCIJA-IZGLED-2: the track of the sessions, one session on it, the repeat of a part, the filter by kind, the copied
// link and the rows of the sessions.
describe("N09Player: the track and its parts", () => {
  afterEach(() => { vi.useRealTimers(); });

  const cut: V3Edit = (state) => state.tr.delete(state.doc.content.size - 4, state.doc.content.size - 1);
  // Changes 1 and 2 are session 1, changes 3 to 5 session 2; change 4 takes text out.
  const SESSIONS: ReplaySession[] = [
    { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
    { number: 2, firstIndex: 1, lastIndex: 1, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
  ];

  async function mount(props: { target?: ReplayTarget; sessions?: ReplaySession[]; submitted?: number } = {}): Promise<HTMLElement> {
    const r = await buildRecordV3([[append(" Prva."), append(" Druga.")], [append(" Treća."), cut, append(" Kraj.")]]);
    const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    if (!player.ok) throw new Error(player.reason);
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(N09Player, { player, sessions: props.sessions ?? SESSIONS, target: props.target ?? { kind: "step", index: 1 }, submitted: props.submitted ?? null })));
    return host.querySelector<HTMLElement>("[data-rp-window]")!;
  }
  const shown = (win: HTMLElement) => win.querySelector("[role=status] b")!.textContent;
  const track = (win: HTMLElement) => win.querySelector<HTMLInputElement>(`[data-rp-track] input[type=range]`)!;
  const button = (within: ParentNode, name: string) =>
    [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.getAttribute("aria-label") === name || b.textContent === name)!;
  const click = (b: HTMLElement) => act(() => b.click());
  const type = (input: HTMLInputElement, value: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  describe("the track", () => {
    it("is one slider over the whole work that says the change, its session and its kind", async () => {
      const win = await mount();
      expect(track(win).getAttribute("aria-label")).toBe(tm.slider);
      expect([track(win).min, track(win).max]).toEqual(["1", "5"]);
      type(track(win), "4");
      expect(shown(win)).toBe(m.sliderValue(4, 5));
      expect(track(win).getAttribute("aria-valuetext")).toBe(tm.valueText(4, 5, { number: 2, date: "15. 10. 2026." }, km.title.delete));
      expect(win.querySelector("[data-rp-track] path[data-tone=delete]")).not.toBeNull();
    });

    it("leaves the year out of the dates under the track only while the sessions share it", async () => {
      const dates = (win: HTMLElement) => [...win.querySelectorAll("[data-rp-track] small")].map((date) => date.textContent);
      expect(dates(await mount())).toEqual(["14. 10.", "15. 10."]);
      act(() => root!.unmount()); root = null; document.body.innerHTML = "";
      const nextYear = { ...SESSIONS[1]!, startedAt: "2027-01-15T08:02:00.000Z", endedAt: "2027-01-15T08:30:00.000Z" };
      expect(dates(await mount({ sessions: [SESSIONS[0]!, nextYear] }))).toEqual(["14. 10. 2026.", "15. 1. 2027."]);
    });

    it("has the same speed in the bar and in the settings, where a phone keeps it", async () => {
      const win = await mount();
      const bar = win.querySelector<HTMLSelectElement>(`select[aria-label="${m.speed}"]`)!;
      const settings = openSettings(win);
      const inside = settings.querySelector<HTMLSelectElement>(`select[aria-label="${m.speed}"]`)!;
      expect(inside.value).toBe(bar.value);
      act(() => { inside.value = "8"; inside.dispatchEvent(new Event("change", { bubbles: true })); });
      expect(bar.value).toBe("8");
      expect(bar.selectedOptions[0]!.textContent).toBe("8×");
    });

    it("shows only the session the replay is in when asked, and the whole work again", async () => {
      const win = await mount({ target: { kind: "step", index: 4 } });
      const choose = (text: string) => { const settings = openSettings(win); click(button(settings.querySelector(`[role=group][aria-label="${tm.trackTitle}"]`)!, text)); closeSettings(settings); };
      choose(tm.trackSession);
      expect(track(win).getAttribute("aria-label")).toBe(tm.sliderSession(2));
      expect([track(win).min, track(win).max, track(win).value]).toEqual(["3", "5", "4"]);
      // The replay itself is not narrowed: the count and the step back past the session are the whole work's.
      type(track(win), "3");
      click(button(win, m.stepBack));
      expect(shown(win)).toBe(m.sliderValue(2, 5));
      expect(track(win).getAttribute("aria-label")).toBe(tm.sliderSession(1));
      choose(tm.trackWhole);
      expect([track(win).min, track(win).max]).toEqual(["1", "5"]);
    });

    it("opens and closes the rows of the sessions, and keeps the rail alone for a record without sessions", async () => {
      const win = await mount();
      const lanes = win.querySelector<HTMLElement>("#rp-lanes")!;
      const toggle = win.querySelector<HTMLButtonElement>("[aria-controls=rp-lanes]")!;
      expect(lanes.hidden).toBe(true);
      click(toggle);
      expect(lanes.hidden).toBe(false);
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
      act(() => root!.unmount()); root = null; document.body.innerHTML = "";
      const plain = await mount({ sessions: [] });
      expect(plain.querySelector("[data-rp-track]")).toBeNull();
      expect(plain.querySelector("[aria-controls=rp-lanes]")).toBeNull();
      expect(plain.querySelector<HTMLElement>("#rp-lanes")!.hidden).toBe(false);
      expect(plain.querySelector("#rp-r")).not.toBeNull();
    });

    it("marks the submitted version only when the page is pinned to one", async () => {
      let win = await mount();
      expect(win.textContent).not.toContain("Predana verzija");
      act(() => root!.unmount()); root = null; document.body.innerHTML = "";
      win = await mount({ submitted: 3 });
      expect(win.textContent).toContain(km.submitted(3));
    });
  });

  describe("the repeat of a part", () => {
    const openRepeat = (win: HTMLElement) => { click(win.querySelector<HTMLButtonElement>(`button[aria-haspopup=dialog][aria-label="${tm.repeatTitle}"]`)!); return win.querySelector<HTMLElement>("#rp-repeat")!; };

    it("plays the chosen session over and over and stops when told", async () => {
      const win = await mount({ target: { kind: "step", index: 4 } });
      vi.useFakeTimers();
      click(button(openRepeat(win), tm.repeatSession(2)));
      expect(win.querySelector("#rp-repeat")).toBeNull();
      expect(shown(win)).toBe(m.sliderValue(2, 5));
      expect(win.querySelector("[data-rp-loop]")).not.toBeNull();
      const seen: string[] = [];
      const end = m.sliderValue(5, 5);
      const again = () => seen.filter((s) => s === end).length > 1 && seen[seen.length - 1] !== end;
      for (let i = 0; i < 200 && !again(); i++) {
        await act(async () => { await vi.advanceTimersByTimeAsync(100); });
        const now = shown(win)!;
        if (seen[seen.length - 1] !== now) seen.push(now);
      }
      // It reached the end of the part more than once and never left it.
      expect(seen.filter((s) => s === m.sliderValue(5, 5)).length).toBeGreaterThan(1);
      expect(seen).not.toContain(m.sliderValue(1, 5));
      expect(win.querySelector("[data-play]")!.getAttribute("aria-pressed")).toBe("true");
      click(button(openRepeat(win), tm.repeatNone));
      expect(win.querySelector("[data-rp-loop]")).toBeNull();
      expect(win.querySelector("[data-play]")!.getAttribute("aria-pressed")).toBe("false");
    });

    it("takes a range in order and within the work, and says what is wrong otherwise", async () => {
      const win = await mount();
      vi.useFakeTimers();
      const dialog = openRepeat(win);
      const [from, to] = [...dialog.querySelectorAll<HTMLInputElement>("input[type=number]")] as [HTMLInputElement, HTMLInputElement];
      for (const [a, b] of [["4", "2"], ["0", "2"], ["1", "9"], ["", "2"], ["1.5", "2"]]) {
        type(from, a!); type(to, b!);
        click(button(dialog, tm.repeatSet));
        expect(dialog.querySelector("[role=alert]")!.textContent).toBe(tm.repeatInvalid(5));
        expect(from.getAttribute("aria-invalid")).toBe("true");
        expect(win.querySelector("[data-rp-loop]")).toBeNull();
      }
      type(from, "2"); type(to, "3");
      click(button(dialog, tm.repeatSet));
      expect(win.querySelector("#rp-repeat")).toBeNull();
      expect(shown(win)).toBe(m.sliderValue(1, 5));
      expect(openSettings(win).textContent).toContain(tm.repeatOn(2, 3));
    });

    it("ends when the reader goes to a change outside the part", async () => {
      const win = await mount({ target: { kind: "step", index: 4 } });
      vi.useFakeTimers();
      click(button(openRepeat(win), tm.repeatSession(2)));
      type(track(win), "1");
      expect(win.querySelector("[data-rp-loop]")).toBeNull();
    });
  });

  describe("the filter by kind", () => {
    it("narrows the list to one kind and brings all of it back, without moving the replay", async () => {
      const win = await mount({ target: { kind: "step", index: 4 } });
      const rows = () => [...win.querySelectorAll<HTMLElement>("li[data-kind]")].map((li) => li.dataset.kind);
      const all = rows();
      expect(new Set(all).size).toBeGreaterThan(1);
      const only = [...win.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${km.filterLabel}"] button`)].find((b) => b.getAttribute("aria-label") === km.filterButton("Izbrisano", 1))!;
      expect(only.getAttribute("aria-pressed")).toBe("false");
      click(only);
      expect(only.getAttribute("aria-pressed")).toBe("true");
      expect(rows()).toEqual(["delete"]);
      expect(shown(win)).toBe(m.sliderValue(4, 5));
      // A second kind is shown beside the first one, in the order of the record.
      const typed = [...win.querySelectorAll<HTMLButtonElement>(`[role=group][aria-label="${km.filterLabel}"] button`)].find((b) => b.dataset.tone === "type")!;
      click(typed);
      expect(rows()).toEqual(all.filter((kind) => kind === "delete" || kind === "type"));
      click(typed);
      expect(rows()).toEqual(["delete"]);
      click(only);
      expect(rows()).toEqual(all);
    });
  });

  describe("the link to the change shown", () => {
    const copy = async (win: HTMLElement) => { await act(async () => { button(win, tm.copyLink).click(); await Promise.resolve(); }); };

    it("is copied, and the page says so", async () => {
      const writeText = vi.fn((_: string) => Promise.resolve());
      vi.stubGlobal("navigator", { ...window.navigator, clipboard: { writeText } });
      const win = await mount({ target: { kind: "step", index: 4 } });
      await copy(win);
      expect(writeText).toHaveBeenCalledTimes(1);
      const url = new URL(writeText.mock.calls[0]![0]);
      expect(url.pathname).toBe(window.location.pathname);
      expect([...url.searchParams]).toEqual([["promjena", "4"]]);
      expect(win.querySelector("[data-rp-note]")!.textContent).toBe(tm.copied);
    });

    it("is shown to be copied by hand when the browser refuses, and Escape gives the focus back", async () => {
      vi.stubGlobal("navigator", { ...window.navigator, clipboard: { writeText: () => Promise.reject(new Error("no")) } });
      const win = await mount({ target: { kind: "step", index: 4 } });
      await copy(win);
      const field = win.querySelector<HTMLInputElement>("#rp-link input")!;
      expect(field.value).toMatch(/\?promjena=4$/);
      act(() => { field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
      expect(win.querySelector("#rp-link")).toBeNull();
      expect(win.hidden).toBe(false);
      expect(document.activeElement).toBe(button(win, tm.copyLink));
    });
  });
});
