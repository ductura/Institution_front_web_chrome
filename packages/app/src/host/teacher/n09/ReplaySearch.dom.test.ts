// @vitest-environment jsdom
// REP-4: the search and the help dialogs over the mounted player. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { replayStepsFor } from "@/client/replay";
import { buildRecordV4, type V4Edit, v4Schema, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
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
const dialogs = () => [...document.querySelectorAll<HTMLElement>("dialog")];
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

it.each(["student", "teacher"] as const)("distinguishes matching titles and resumes a successful search only inside the same %s replay", async perspective => {
  const block = (n: number, tag: "paragraph" | "heading", text: string): V4Edit => state =>
    state.tr.insert(state.doc.content.size, v4Schema.nodes[tag]!.create({
      nodeId: `dddddddd-dddd-4ddd-8ddd-${String(n).padStart(12, "0")}`, ...(tag === "heading" && { level: 1 }),
    }, v4Schema.text(text)));
  const built = await buildRecordV4([[
    block(1, "heading", "Bilješke"), block(2, "paragraph", "Ista riječ."),
    block(3, "heading", "Bilješke"), block(4, "paragraph", "Ista riječ."),
  ]]);
  const record = { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} };
  const player = await buildReplayPlayer(record, replayStepsFor(record)!);
  if (!player.ok) throw new Error(player.reason);
  const host = await mount({ player, perspective });
  const input = () => document.querySelector<HTMLInputElement>("dialog input[type=search]")!;
  const hits = () => [...document.querySelectorAll("dialog [role=option] small")].map(el => el.textContent!);
  press(host.querySelector("[role=group]")!, "/");
  type(input(), "Ista riječ");
  const places = hits();
  expect(places).toHaveLength(2);
  expect.soft(places[0]).toContain("Bilješke (1 od 2), odlomak 1");
  expect.soft(places[1]).toContain("Bilješke (2 od 2), odlomak 1");
  press(input(), "ArrowDown");
  press(input(), "ArrowDown");
  press(input(), "Enter");
  const window = host.querySelector("[data-rp-window]")!;
  const slider = window.querySelector<HTMLInputElement>('input[type="range"]')!;
  expect(slider.value).toBe(/promjena (\d+)/.exec(places[1]!)![1]);
  press(window, "/");
  expect(input().value).toBe("Ista riječ");
  expect(hits()).toEqual(places);
  press(input(), "Escape");
  press(window, "Escape");
  press(host.querySelector("[role=group]")!, "/");
  expect(input().value).toBe("");
});

it("discards the open query and the last result on a change of reader or submission", async () => {
  const r = await buildRecordV3([[citeAndFootnote, typeAt(3, " Sintetična rečenica.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  const host = await mount({ player, perspective: "teacher" });
  const input = () => document.querySelector<HTMLInputElement>("dialog input[type=search]");
  press(host.querySelector("[role=group]")!, "/");
  for (const props of [{ perspective: "student" }, { perspective: "student", submitted: 1 }] as const) {
    type(input()!, "rečenica");
    press(input()!, "Enter");
    press(host.querySelector("[data-rp-window]")!, "/");
    expect(input()?.value).toBe("rečenica");
    act(() => root!.render(h(N09Player, { player, ...props })));
    expect(input()).toBeNull();
    press(host.querySelector("[data-rp-window]")!, "/");
    expect(input()?.value).toBe("");
  }
});
