// @vitest-environment jsdom
// ED-REPRODUKCIJA-VIDEO: the marks on the track over the mounted player. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, citeAndFootnote, pasteAt, typeAt, V3_START_JCS } from "@/client/replay-record/replay-record-v3.fixture";

import { N09Player } from "./ReplayPage";
import { n09Messages as m } from "./messages.hr";
import { panelMessages as pm } from "./panel.messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/replay", async (original) => ({ ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(() => new Promise(() => {})) }));

let root: Root | null = null;
// ED-REPRODUKCIJA-RED: the bar and the mark's card are in the replay's window, and a key that moves the replay opens it.
// jsdom has neither of the two things the window's sheet asks when it follows the place written at.
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers();
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const PASTED = "Izmišljeni zalijepljeni odlomak teksta.";

async function mount(): Promise<HTMLElement> {
  const r = await buildRecordV3([[citeAndFootnote, typeAt(3, "A"), pasteAt(3, PASTED), typeAt(3, "B"), typeAt(3, "C")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player })));
  return host;
}
const press = (el: Element, key: string) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const shown = (host: HTMLElement) => host.querySelector("[role=status] b")!.textContent;
// Under act a state update renders, and sets the next timer, only when act ends: one tick per act.
const run = async () => { for (let i = 0; i < 40; i++) await act(async () => { await vi.advanceTimersByTimeAsync(200); }); };
const marks = (host: HTMLElement) => [...host.querySelectorAll<HTMLButtonElement>(`[aria-label="${m.marksLabel}"] button`)];

describe("N09Player marks", () => {
  it("marks the paste by its change and characters, and seeks to it", async () => {
    const host = await mount();
    const [mark, ...rest] = marks(host);
    expect(rest).toEqual([]);
    const label = mark!.getAttribute("aria-label")!;
    const n = Number(/promjena (\d+)/.exec(label)![1]);
    expect(label).toBe(m.markPaste(n, m.chars([...PASTED].length)));
    // Every mark has the same size, set by the stylesheet: none carries a size of its own, whatever came in at once.
    expect(mark!.style.width).toBe("");
    expect(mark!.style.height).toBe("");
    const total = Number(/od (\d+)/.exec(shown(host)!)![1]);
    press(host.querySelector("[role=group]")!, "Home");
    act(() => mark!.click());
    expect(shown(host)).toBe(m.sliderValue(n, total));
    expect(mark!.getAttribute("aria-current")).toBe("step");
  });

  it("stops playback on the paste, and plays past it when pausing is off", async () => {
    const host = await mount();
    act(() => host.querySelector<HTMLInputElement>("input[role=switch]")!.click());
    // The frame waited for moves the focus into the window.
    await act(async () => {
      [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === m.popOpen)!.click();
      await new Promise((done) => setTimeout(done, 40));
    });
    const n = Number(/promjena (\d+)/.exec(marks(host)[0]!.getAttribute("aria-label")!)![1]);
    const total = Number(/od (\d+)/.exec(shown(host)!)![1]);
    const region = host.querySelector("[role=group]")!;
    vi.useFakeTimers();
    press(region, "Home");
    press(region, " ");
    await run();
    expect(shown(host)).toBe(m.sliderValue(n, total));
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-label")).toBe(m.play);
    // The prototype's card of the mark: the facts of the paste, and "Nastavi" takes the focus to play on.
    const card = host.querySelector(`[aria-label="${m.sideLabel}"] section`)!;
    expect(card.textContent).toContain(m.eventPaste);
    expect(card.textContent).toContain(m.eventChars(m.chars([...PASTED].length)));
    expect(document.activeElement?.textContent).toBe(m.eventGo);
    // "Nastavi" only plays on: pressed while playing, it does not stop playback.
    act(() => (document.activeElement as HTMLButtonElement).click());
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-pressed")).toBe("true");
    act(() => [...card.querySelectorAll("button")].find((b) => b.textContent === m.eventGo)?.click());
    expect(host.querySelector("button[data-play]")?.getAttribute("aria-pressed")).toBe("true");
    // The card goes once playback moves on; the focus is on the play button, so the keys keep working.
    expect(document.activeElement).toBe(host.querySelector("button[data-play]"));
    await act(async () => { await vi.advanceTimersByTimeAsync(400); });
    expect(host.querySelector(`[aria-label="${m.sideLabel}"] section`)).toBeNull();
    expect(document.activeElement).toBe(host.querySelector("button[data-play]"));

    const pause = [...host.querySelectorAll("label")].find((l) => l.textContent === m.pauseAtMarks)!.querySelector("input")!;
    act(() => pause.click());
    press(region, "Home");
    press(region, " ");
    await run();
    expect(shown(host)).toBe(m.sliderValue(total, total));
  });
});

describe("N09Player sheet", () => {
  it("outlines the paste being shown with the caret after it, and keeps a wash on it later", async () => {
    const host = await mount();
    const pastedText = () => [...host.querySelectorAll("[role=document] [data-origin=pasted]")].map((el) => el.textContent).join("");
    act(() => marks(host)[0]!.click());
    expect(host.querySelector("[role=document] ins[data-origin=pasted]")?.textContent).toBe(PASTED);
    expect(host.querySelectorAll("[role=document] [aria-hidden=true]").length).toBe(1);
    // The legend under the track says what the warm wash means (the prototype's legend, in place of a note on the sheet).
    expect(host.textContent).toContain(m.legendPaste);

    press(host.querySelector("[role=group]")!, "End");
    expect(host.querySelector("[role=document] ins[data-origin=pasted]")).toBeNull();
    expect(host.querySelector("[role=document] mark[data-origin=pasted]")).not.toBeNull();
    expect(pastedText()).toBe(PASTED);
  });

  it("reads the provenance of the revision that \"Prije\" shows, not of the one after the change", async () => {
    const host = await mount();
    const pasted = () => host.querySelectorAll("[role=document] [data-origin=pasted]");
    // The paste goes in before the typed "A": read against the text after it, "A" would show as pasted in the before view.
    act(() => marks(host)[0]!.click());
    expect(pasted().length).toBeGreaterThan(0);
    act(() => host.querySelector<HTMLButtonElement>(`button[aria-label="${pm.beforeLabel}"]`)!.click());
    expect(host.querySelector(`button[aria-label="${pm.afterLabel}"]`)?.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("[role=document]")!.textContent).not.toContain(PASTED);
    expect(pasted().length).toBe(0);
  });
});
