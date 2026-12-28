// @vitest-environment jsdom
// ED-REPRODUKCIJA-RED: the replay's own window over the mounted player: it opens from the page's button and closes back
// to it, Escape closes the key before the window, and Tab stays inside. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { BLOCK_D, buildRecord, jcsOf, recordSchema, startNode } from "@/client/replay-record/replay-record.fixture";
import { enterAt } from "./enter.fixture";
import { N09Player } from "./ReplayPage";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";
import { closeButton, openLegend, openMore, rowButton } from "./settings.fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/replay", async (original) => ({ ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(() => new Promise(() => {})) }));

let root: Root | null = null;
// jsdom has neither of the two things the window's sheet asks when it follows the place of a move made while stopped.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 1, lastIndex: 1, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];

async function mount(stopped = false): Promise<HTMLElement> {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")]]);
  const built = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!built.ok) throw new Error(built.reason);
  // The v3 fixture writes no break, so the record's stop after the last change is added to the built player's entries.
  const player = stopped ? { ...built, entries: [...built.entries, { entry: "gap" as const, gap: "not_resumed" as const, beforeIndex: built.total + 1 }] } : built;
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, sessions: SESSIONS })));
  return host;
}
const byText = (within: ParentNode, text: string) => [...within.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === text)!;
const win = (host: HTMLElement) => host.querySelector<HTMLElement>(`[role=dialog][aria-label="${m.popTitle}"]`)!;
const open = (host: HTMLElement) => act(() => byText(host, m.popOpen).click());
/** Sends a key to the focused element; true when nobody took the key from the browser. */
const press = (key: string, shiftKey = false): boolean => {
  const event = new KeyboardEvent("keydown", { key, shiftKey, bubbles: true, cancelable: true });
  act(() => { document.activeElement!.dispatchEvent(event); });
  return !event.defaultPrevented;
};
/** What Tab can reach in the window, in order. */
const stops = (host: HTMLElement) =>
  [...win(host).querySelectorAll<HTMLElement>("button, input, select, [tabindex]:not([tabindex='-1'])")].filter((el) => !el.hasAttribute("disabled") && el.closest("[hidden]") === null);

describe("N09Player: the replay's own window", () => {
  it("is closed on the page, opens playing from the page's button, and closes back to that button", async () => {
    const host = await mount();
    expect(win(host).hidden).toBe(true);
    expect(win(host).getAttribute("aria-modal")).toBe("true");
    expect(byText(host, m.popOpen).closest("[role=dialog]")).toBeNull();
    open(host);
    expect(win(host).hidden).toBe(false);
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("true");
    act(() => byText(win(host), m.popClose).click());
    expect(win(host).hidden).toBe(true);
    expect(host.querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement).toBe(byText(host, m.popOpen));
  });

  it("lets a chosen paragraph go when the page's button plays the whole work", async () => {
    const host = await mount();
    act(() => byText(host, messagesHr.replay.scopeOne).click());
    const paragraph = host.querySelector<HTMLSelectElement>("#replay-paragraph")!;
    expect(paragraph.disabled).toBe(false);
    open(host);
    expect(paragraph.disabled).toBe(true);
    const card = host.querySelector<HTMLElement>(`[role=group][aria-label="${messagesHr.replay.scopeTitle}"]`)!;
    expect(byText(card, messagesHr.replay.scopeWhole).getAttribute("aria-pressed")).toBe("true");
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("true");
  });

  it("holds the sheet, the bar and the status line, and leaves the sessions on the page", async () => {
    const host = await mount();
    expect(win(host).querySelector(`[role=group][aria-label="${m.controlsLabel}"]`)).not.toBeNull();
    expect(win(host).querySelector("[role=status]")).not.toBeNull();
    const sessions = host.querySelector("#rp-side-sessions")!;
    expect(sessions.closest("[role=dialog]")).toBeNull();
  });

  it("locks the page's scroll while it is open and gives back what the page had", async () => {
    document.body.style.overflow = "scroll";
    try {
      const host = await mount();
      expect(document.body.style.overflow).toBe("scroll");
      open(host);
      expect(document.body.style.overflow).toBe("hidden");
      act(() => byText(win(host), m.popClose).click());
      expect(document.body.style.overflow).toBe("scroll");
      // Taken off the page while open, it leaves no lock behind.
      open(host);
      expect(document.body.style.overflow).toBe("hidden");
      act(() => root?.unmount());
      root = null;
      expect(document.body.style.overflow).toBe("scroll");
    } finally {
      document.body.style.overflow = "";
    }
  });

  it("moves the sheet to the place of a move made by hand, at once when motion is to be reduced, and leaves it when the place is in view", async () => {
    // jsdom lays nothing out: the paragraph of the change ends at `bottom` of a region 400 high.
    let bottom = 380;
    const box = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return (this.matches('[data-focus="on"]') ? { top: bottom - 20, bottom, height: 20 } : { top: 0, bottom: 400, height: 400 }) as DOMRect;
    });
    const scrolled = vi.fn();
    Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: scrolled });
    try {
      // Too near the lower edge, motion reduced: the sheet goes there at once, the paragraph to a third of the height.
      let host = await mount();
      act(() => byText(host, m.previous).click());
      expect(win(host).hidden).toBe(false);
      expect(scrolled).toHaveBeenLastCalledWith({ top: 240, behavior: "auto" });
      const stage = scrolled.mock.contexts.at(-1) as HTMLElement;
      expect(win(host).contains(stage)).toBe(true);
      expect(stage.querySelector('[data-focus="on"]')).not.toBeNull();
      act(() => root?.unmount());
      document.body.innerHTML = "";

      // The same with motion allowed: the sheet glides.
      vi.stubGlobal("matchMedia", () => ({ matches: false }));
      host = await mount();
      act(() => byText(host, m.previous).click());
      expect(scrolled).toHaveBeenLastCalledWith({ top: 240, behavior: "smooth" });
      act(() => root?.unmount());
      document.body.innerHTML = "";

      // The place is already in view: the sheet stays where it is.
      scrolled.mockClear();
      bottom = 360;
      host = await mount();
      act(() => byText(host, m.previous).click());
      expect(win(host).hidden).toBe(false);
      expect(scrolled).not.toHaveBeenCalled();
    } finally {
      box.mockRestore();
    }
  });

  it("moves the sheet by a line or two, at once and without a glide, when the place written at runs low while it plays", async () => {
    const box = vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ top: 0, bottom: 380, height: 400 }) as DOMRect);
    const scrolled = vi.fn();
    Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: scrolled });
    vi.useFakeTimers();
    try {
      const host = await mount();
      open(host);
      // It holds a beat on the empty sheet, then the first change comes while it plays.
      await act(async () => { await vi.advanceTimersByTimeAsync(950); });
      expect(win(host).querySelector("[role=status] b")!.textContent).toBe(m.sliderValue(1, 2));
      expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("true");
      // 380 of 400 is below the band: the sheet goes up by 380 - 400 * 0.58, and no smooth scroll is asked for.
      const moved = [...win(host).querySelectorAll<HTMLElement>("div")].filter((el) => el.scrollTop !== 0);
      expect(moved).toHaveLength(1);
      expect(moved[0]!.scrollTop).toBeCloseTo(148, 5);
      expect(scrolled).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
      box.mockRestore();
    }
  });

  it("opens the window from every control on the page that moves the replay, so the move is seen and said", async () => {
    const said = (host: HTMLElement) => win(host).querySelector("[role=status] b")!.textContent;
    // "Prethodna promjena": the work stands on its last change, so the move goes to change 1.
    let host = await mount();
    const previous = byText(host, m.previous);
    expect(previous.closest("[role=dialog]")).toBeNull();
    previous.focus();
    act(() => previous.click());
    expect(win(host).hidden).toBe(false);
    expect(said(host)).toBe(m.sliderValue(1, 2));
    expect(win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed")).toBe("false");
    act(() => byText(win(host), m.popClose).click());
    // On change 1 there is no previous change: that button is now disabled, so the focus goes to the page's main button.
    expect(previous.disabled).toBe(true);
    expect(document.activeElement).toBe(byText(host, m.popOpen));
    act(() => root?.unmount());
    document.body.innerHTML = "";

    // "Skoči na sesiju" in the fold of controls.
    host = await mount();
    const jump = [...host.querySelectorAll("select")].find((el) => el.closest("label")?.textContent?.startsWith(m.jump) === true)!;
    expect(jump.closest("[role=dialog]")).toBeNull();
    act(() => {
      jump.value = "1";
      jump.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(win(host).hidden).toBe(false);
    expect(said(host)).toBe(m.sliderValue(1, 2));
    act(() => root?.unmount());
    document.body.innerHTML = "";

    // The session's row in the fold of sessions.
    host = await mount();
    act(() => host.querySelector<HTMLButtonElement>('[aria-controls="rp-details"]')!.click());
    act(() => host.querySelector<HTMLElement>("#rp-details > details > summary")!.click());
    act(() => host.querySelector<HTMLElement>("#replay-sessions")!.click());
    const row = byText(host, m.sessionGo(1));
    row.focus();
    act(() => row.click());
    expect(win(host).hidden).toBe(false);
    expect(said(host)).toBe(m.sliderValue(1, 2));
    // The session row stays mounted for an exact return.
    act(() => byText(win(host), m.popClose).click());
    expect(row.isConnected).toBe(true);
    expect(document.activeElement).toBe(row);
    act(() => root?.unmount());
    document.body.innerHTML = "";

    // A key of the page: Home goes to the first change.
    host = await mount();
    act(() => { host.querySelector("#rp-made")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true })); });
    expect(win(host).hidden).toBe(false);
    expect(said(host)).toBe(m.sliderValue(1, 2));
  });

  it("opens the window from the gap's own button on the page", async () => {
    const host = await mount(true);
    act(() => host.querySelector<HTMLButtonElement>('[aria-controls="rp-details"]')?.click());
    const go = [...host.querySelectorAll<HTMLButtonElement>("#replay-gaps button, section button")].find((b) => b.textContent === messagesHr.replay.goTo.replace("{n}", "2"));
    if (go === undefined) throw new Error("the gap's button is not on the page");
    act(() => byText(host, m.previous).click());
    act(() => byText(win(host), m.popClose).click());
    expect(win(host).hidden).toBe(true);
    go.focus();
    act(() => go.click());
    expect(win(host).hidden).toBe(false);
    expect(win(host).querySelector("[role=status] b")!.textContent).toBe(m.sliderValue(2, 2));
    // Closing returns the focus to the control that opened the window.
    act(() => byText(win(host), m.popClose).click());
    expect(document.activeElement).toBe(go);
  });

  it("says a gap of the record inside the window, in the bar, and nowhere behind it", async () => {
    const host = await mount(true);
    // The player stands on the work's last change, where the record stops; opening the window would play from the start.
    const notes = [...host.querySelectorAll<HTMLElement>("[role=note]")];
    expect(notes).toHaveLength(1);
    expect(notes[0]!.closest("[role=dialog]")).toBe(win(host));
    expect(notes[0]!.closest(`aside[aria-label="${m.panelTitle}"]`)).not.toBeNull();
    expect(notes[0]!.textContent).toContain(messagesHr.replay.gapTitle);
    expect(win(host).querySelector("[role=status]")!.textContent).toContain(m.sourceGap);
  });

  it("shows no gap note for a record with no gap", async () => {
    const host = await mount();
    open(host);
    expect(host.querySelector("[role=note]")).toBeNull();
  });

  it("closes the key on the first Escape and the window on the second", async () => {
    const host = await mount();
    open(host);
    // The browser's own modal dialog: what is behind it cannot be reached. jsdom has none, so it is given one that is counted.
    const modal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute("open", ""); });
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: modal });
    let key: HTMLElement;
    try {
      key = openLegend(win(host));
      expect(modal).toHaveBeenCalledTimes(3);
      expect(modal.mock.contexts.at(-1)).toBe(key);
    } finally { delete (HTMLDialogElement.prototype as { showModal?: unknown }).showModal; }
    // The key is a window of its own and takes its name from its heading.
    expect(key.tagName).toBe("DIALOG");
    expect(document.getElementById(key.getAttribute("aria-labelledby")!)!.textContent).toBe(m.popLegend);
    for (const title of Object.values(km.title)) expect(key.textContent).toContain(title);
    expect(key.textContent).toContain(m.popKeyNoteNote);
    expect(key.textContent).toContain(m.timing);
    expect(document.activeElement).toBe(closeButton(key));
    press("Escape");
    expect(win(host).querySelector("[data-rp-dialog]")).toBeNull();
    expect(win(host).hidden).toBe(false);
    // The settings led to it, so the focus goes back to their button.
    expect(document.activeElement).toBe(win(host).querySelector(`button[aria-label="${m.options}"]`));
    press("Escape");
    expect(win(host).hidden).toBe(true);
    expect(document.activeElement).toBe(byText(host, m.popOpen));
  });

  it("takes the focus itself after a click beside every control, so the keys still move the replay", async () => {
    const host = await mount();
    act(() => byText(host, m.popOpen).click());
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    act(() => win(host).focus());
    expect(document.activeElement).toBe(win(host));
    const play = win(host).querySelector("button[data-play]")!;
    const before = play.getAttribute("aria-pressed");
    press(" ");
    expect(play.getAttribute("aria-pressed")).not.toBe(before);
  });

  it("keeps Tab inside the window: from the last control to the first, and back", async () => {
    const host = await mount();
    open(host);
    const all = stops(host);
    expect(all.length).toBeGreaterThan(2);
    const first = all[0]!;
    const last = all[all.length - 1]!;
    last.focus();
    expect(press("Tab")).toBe(false);
    expect(document.activeElement).toBe(first);
    expect(press("Tab", true)).toBe(false);
    expect(document.activeElement).toBe(last);
    // Between the two the browser moves the focus itself.
    all[1]!.focus();
    expect(press("Tab")).toBe(true);
  });

  it("closes a dialog by its button and by a click beside it, and never by a click inside", async () => {
    const host = await mount();
    open(host);
    const help = () => {
      const more = openMore(win(host));
      act(() => rowButton(more, tm.help)!.click());
      return win(host).querySelector<HTMLElement>("[data-rp-dialog]")!;
    };
    let dialog = help();
    act(() => dialog.querySelector<HTMLElement>("dl")!.click());
    expect(dialog.isConnected).toBe(true);
    // jsdom gives the dialog an empty box at 0,0, so a point at 5,5 lies beside it.
    act(() => dialog.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 5, clientY: 5 })));
    expect(win(host).querySelector("[data-rp-dialog]")).toBeNull();
    dialog = help();
    act(() => closeButton(dialog).click());
    expect(win(host).querySelector("[data-rp-dialog]")).toBeNull();
    expect(win(host).hidden).toBe(false);
  });

  it("keeps Tab inside the key while the key is open", async () => {
    const host = await mount();
    open(host);
    const close = closeButton(openLegend(win(host)));
    close.focus();
    expect(press("Tab")).toBe(false);
    expect(document.activeElement).toBe(close);
  });

  it("leaves Home, End and the arrows to the open key: the replay behind it does not move", async () => {
    const host = await mount();
    open(host);
    const close = closeButton(openLegend(win(host)));
    close.focus();
    const said = (h: HTMLElement) => win(h).querySelector("[role=status] b")!.textContent;
    const before = said(host);
    for (const key of ["Home", "End", "ArrowLeft", "ArrowRight"]) {
      // Not taken by the replay's keys, so the key's own content can scroll.
      expect(press(key)).toBe(true);
      expect(said(host)).toBe(before);
    }
    expect(win(host).querySelector("#rp-legend")).not.toBeNull();
  });
});

it("without sessions jumps to a submission by its shown number and returns to the moment", async () => {
  const end = 1 + startNode.firstChild!.content.size;
  const record = buildRecord(startNode, [
    { at: "10:00", events: [{ edit: tr => enterAt(tr, end, BLOCK_D) }, { edit: tr => { tr.insert(end + 2, recordSchema.text("Vrt")); } }] },
    { at: "10:02", events: [{ edit: tr => { tr.insert(end + 5, recordSchema.text(".")); } }] },
  ]);
  const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: record.segments,
    head: record.head, resumeDocuments: {} }, createBrowserReplayStepsV1());
  if (!player.ok) throw new Error(player.reason);
  expect(player.total).toBe(4);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  // The start already has text. Nothing places a first text or a submission.
  act(() => root!.render(h(N09Player, { player })));
  expect(host.querySelector("[data-moment]")).toBeNull();
  act(() => root!.render(h(N09Player, { player, submitted: 8 })));
  const moments = host.querySelectorAll<HTMLButtonElement>("[data-moment]");
  expect(moments).toHaveLength(1);
  const button = moments[0]!;
  // The paragraph identifier is shown with Enter. Step four is shown as change three.
  expect(button.textContent).toContain("Predaja rada");
  expect(button.textContent).toContain("Promjena 3");
  act(() => { button.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true, cancelable: true })); });
  const position = () => win(host).querySelector("[role=status] b")!.textContent;
  expect(position()).toBe(m.sliderValue(1, 3));
  press("Escape");
  expect(win(host).hidden).toBe(true);
  act(() => button.click());
  expect(win(host).hidden).toBe(false);
  expect(position()).toBe(m.sliderValue(3, 3));
  press("Escape");
  expect(win(host).hidden).toBe(true);
  expect(document.activeElement).toBe(button);
});
