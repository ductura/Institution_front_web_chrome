// @vitest-environment jsdom
// REP-5: how the replay window is shown: "Aa" (frame, sheet, text size), "Samo tekst", the pill that brings the sheet back,
// the paragraph's own changes, and the phone's change row with its drawer. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReplaySession } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { N09Player } from "./ReplayPage";
import { PALETTES } from "./display";
import { displayMessages as dm } from "./display.messages.hr";
import { n09Messages as m } from "./messages.hr";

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
  it("opens \"Aa\" with the frame, the sheet and the size, and changes the window by them", async () => {
    const host = await mount();
    open(host);
    act(() => look(host).click());
    const dialog = win(host).querySelector<HTMLElement>("#rp-look")!;
    expect(dialog.getAttribute("role")).toBe("dialog");
    expect(dialog.textContent).toContain(dm.lookTitle);
    expect(win(host).dataset.tint).toBeUndefined();
    act(() => byText(dialog, dm.tint).click());
    expect(win(host).dataset.tint).toBe("on");
    expect(JSON.parse(window.localStorage.getItem(DISPLAY_KEY)!).tint).toBe(true);
    act(() => byText(dialog, dm.tint).click());
    expect(win(host).dataset.tint).toBeUndefined();
    expect(dialog.textContent).not.toContain("·");
    expect(win(host).dataset.frame).toBe("dark");
    act(() => byText(dialog, dm.lookFrameLight).click());
    expect(win(host).dataset.frame).toBe("light");
    expect(byText(dialog, dm.lookFrameLight).getAttribute("aria-pressed")).toBe("true");
    act(() => byText(dialog, dm.lookSheetDark).click());
    expect(win(host).querySelector(".sheet")!.getAttribute("data-sheet-theme")).toBe("dark");
    act(() => byText(dialog, dm.lookPercent(1.3)).click());
    expect(stage(host).style.getPropertyValue("--tz")).toBe("1.3");
    act(() => byText(dialog, dm.lookSheetLight).click());
  });

  it("keeps the frame and the size in this browser, and ignores a value it does not know", async () => {
    const host = await mount();
    open(host);
    act(() => look(host).click());
    act(() => byText(win(host), dm.lookFrameLight).click());
    act(() => byText(win(host), dm.lookPercent(0.9)).click());
    expect(JSON.parse(window.localStorage.getItem(DISPLAY_KEY)!)).toEqual({ frame: "light", zoom: 0.9, palette: "graphite" });
  });

  it("starts from the stored choice", async () => {
    window.localStorage.setItem(DISPLAY_KEY, JSON.stringify({ frame: "light", zoom: 1.15 }));
    const host = await mount();
    expect(win(host).dataset.frame).toBe("light");
    expect(win(host).dataset.palette).toBe("graphite");
    expect(stage(host).style.getPropertyValue("--tz")).toBe("1.15");
  });

  it.each(PALETTES)("keeps %s after reopening the shared player, without changing its text or controls", async (palette) => {
    let host = await mount();
    open(host);
    act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    const text = win(host).querySelector("[role=document]")!.textContent;
    const controls = [...win(host).querySelectorAll<HTMLButtonElement>("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent);
    act(() => look(host).click());
    const dialog = win(host).querySelector<HTMLElement>("#rp-look")!;
    const themes = dialog.querySelector('[aria-labelledby="rp-look-palette"]')!;
    const selected = [...themes.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === dm.palette[palette])!;
    act(() => selected.click());
    expect(selected.getAttribute("aria-pressed")).toBe("true");
    expect(themes.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    expect(win(host).dataset.palette).toBe(palette);
    expect(win(host).querySelector("[role=document]")!.textContent).toBe(text);
    expect(JSON.parse(window.localStorage.getItem(DISPLAY_KEY)!)).toEqual({ frame: "dark", zoom: 1, palette });
    act(() => byText(dialog, dm.dialogClose).click());
    expect([...win(host).querySelectorAll<HTMLButtonElement>("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent)).toEqual(controls);
    act(() => root!.unmount()); root = null; document.body.innerHTML = "";
    host = await mount();
    expect(win(host).dataset.palette).toBe(palette);
  });

  it("closes \"Aa\" with Escape and leaves the window open, and gives the focus back to the button", async () => {
    const host = await mount();
    open(host);
    const button = look(host);
    button.focus();
    act(() => button.click());
    const dialog = win(host).querySelector<HTMLElement>("#rp-look")!;
    expect(dialog.contains(document.activeElement)).toBe(true);
    press(document.activeElement!, "Escape");
    expect(win(host).querySelector("#rp-look")).toBeNull();
    expect(win(host).hidden).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it("keeps Tab inside \"Aa\" while it is open", async () => {
    const host = await mount();
    open(host);
    act(() => look(host).click());
    const dialog = win(host).querySelector<HTMLElement>("#rp-look")!;
    const stops = [...dialog.querySelectorAll<HTMLElement>("button")];
    stops[stops.length - 1]!.focus();
    const event = press(stops[stops.length - 1]!, "Tab");
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(stops[0]);
  });
});

describe("N09Player: Samo tekst", () => {
  it("hides the panel with the button and with F, says how to come back, and Escape returns before it closes", async () => {
    const host = await mount();
    open(host);
    const toggle = win(host).querySelector<HTMLButtonElement>(`button[aria-pressed][aria-label="${m.barTextOnly}"]`)!;
    expect(win(host).dataset.textOnly).toBeUndefined();
    act(() => toggle.click());
    expect(win(host).dataset.textOnly).toBe("on");
    expect(toggle.textContent).toContain(dm.textOnlyOff);
    act(() => toggle.click());
    expect(win(host).dataset.textOnly).toBeUndefined();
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
    expect(row.textContent).toContain(dm.kind.insert);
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
