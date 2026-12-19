// @vitest-environment jsdom
// REP-4: the search and the help dialogs over the mounted player. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, citeAndFootnote, typeAt, V3_START_JCS } from "@/client/replay-record/replay-record-v3.fixture";

import { N09Player } from "./ReplayPage";
import { n09Messages as m } from "./messages.hr";
import { searchMessages as sm, SHORTCUTS } from "./search.messages.hr";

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
});

async function mount(props: Partial<Parameters<typeof N09Player>[0]> = {}): Promise<HTMLElement> {
  const r = await buildRecordV3([[citeAndFootnote, typeAt(3, " Sintetična rečenica.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player, ...props })));
  return host;
}
const press = (el: Element, key: string, init: KeyboardEventInit = {}) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init })); });
const shown = (host: HTMLElement) => host.querySelector("[role=status] b")!.textContent;
const dialogs = () => [...document.querySelectorAll<HTMLElement>("[role=dialog]")].filter((d) => d.getAttribute("aria-label") === null);
const type = (input: HTMLInputElement, value: string) => act(() => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
});

describe("N09Player search and help", () => {
  it("opens the search with /, finds a word with its change and kind, and jumps to it with Enter", async () => {
    const host = await mount();
    const region = host.querySelector("[role=group]")!;
    expect(dialogs()).toHaveLength(0);
    press(region, "/");
    const dlg = dialogs()[0]!;
    expect(dlg.querySelector("h2")!.textContent).toBe(sm.searchTitle);
    const input = dlg.querySelector<HTMLInputElement>("input")!;
    expect(document.activeElement).toBe(input);
    type(input, "REČENICA");
    const status = dlg.querySelector("[role=status]")!.textContent!;
    expect(status).toMatch(/^Broj rezultata: \d+$/);
    expect(status).not.toContain("·");
    const label = dlg.querySelector("[role=option] small")!.textContent!;
    expect(label).toMatch(/^Odlomak \d+, promjena \d+, dodano$/);
    const change = Number(/promjena (\d+)/.exec(label)![1]);
    const total = Number(/od (\d+)/.exec(shown(host)!)![1]);
    // Typing in the box is the box's own: it moves nothing and opens nothing behind it.
    expect(shown(host)).toBe(m.sliderValue(total, total));
    press(input, "Enter");
    expect(dialogs().some((d) => d.querySelector("input[type=search]"))).toBe(false);
    expect(shown(host)).toBe(m.sliderValue(change, total));
  });

  it("says when nothing is found, and Escape closes the search and gives the focus back", async () => {
    const host = await mount();
    const opener = host.querySelector<HTMLElement>("section button")!;
    opener.focus();
    expect(document.activeElement).toBe(opener);
    press(opener, "/");
    const dlg = dialogs()[0]!;
    type(dlg.querySelector("input")!, "nepostojeća riječ");
    expect(dlg.querySelector("[role=status]")!.textContent).toBe(sm.noResults);
    press(dlg.querySelector("input")!, "Escape");
    expect(dialogs()).toHaveLength(0);
    expect(document.activeElement).toBe(opener);
  });

  it("keeps Tab inside the search even when results are shown (they are reached by the arrows, not by Tab)", async () => {
    const host = await mount();
    press(host.querySelector("section button")!, "/");
    const dlg = dialogs()[0]!;
    const input = dlg.querySelector<HTMLInputElement>("input")!;
    type(input, "rečenica");
    expect(dlg.querySelectorAll("[role=option]").length).toBeGreaterThan(0);
    const close = dlg.querySelector<HTMLButtonElement>("button[aria-label]")!;
    input.focus();
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    act(() => { input.dispatchEvent(tab); });
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(close);
  });

  it("opens the help with ?, lists the shortcuts, keeps Tab inside and closes on Escape", async () => {
    const host = await mount();
    const region = host.querySelector("[role=group]")!;
    press(region, "?", { shiftKey: true });
    const dlg = dialogs()[0]!;
    expect(dlg.querySelector("h2")!.textContent).toBe(sm.helpTitle);
    expect(dlg.querySelectorAll("dt")).toHaveLength(SHORTCUTS.length);
    expect(dlg.textContent).not.toContain("·");
    const close = dlg.querySelector<HTMLButtonElement>("button")!;
    expect(document.activeElement).toBe(close);
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    act(() => { close.dispatchEvent(tab); });
    expect(tab.defaultPrevented).toBe(true);
    press(close, "Escape");
    expect(dialogs()).toHaveLength(0);
  });

  it("does not let the keys of a dialog reach the player behind it", async () => {
    const host = await mount();
    const region = host.querySelector("[role=group]")!;
    const total = Number(/od (\d+)/.exec(shown(host)!)![1]);
    press(region, "?", { shiftKey: true });
    const close = dialogs()[0]!.querySelector("button")!;
    press(close, "Home");
    press(close, " ");
    expect(shown(host)).toBe(m.sliderValue(total, total));
    expect(host.querySelector("button[data-play][aria-pressed=true]")).toBeNull();
  });

  it("restarts with R, asks the page for B, F and Enter on a paragraph, and takes no key while typing", async () => {
    const onBookmark = vi.fn(); const onTextOnly = vi.fn();
    const host = await mount({ onBookmark, onTextOnly });
    const region = host.querySelector("[role=group]")!;
    press(region, "b"); press(region, "f");
    expect(onBookmark).toHaveBeenCalledTimes(1);
    expect(onTextOnly).toHaveBeenCalledTimes(1);
    press(region, "r");
    expect(host.querySelector("button[data-play][aria-pressed=true]")).not.toBeNull();
    const field = document.body.appendChild(document.createElement("input"));
    const bubbled = new KeyboardEvent("keydown", { key: "b", bubbles: true, cancelable: true });
    act(() => { host.querySelector("[role=group]")!.appendChild(field); field.dispatchEvent(bubbled); });
    expect(onBookmark).toHaveBeenCalledTimes(1);
    expect(bubbled.defaultPrevented).toBe(false);
  });
});
