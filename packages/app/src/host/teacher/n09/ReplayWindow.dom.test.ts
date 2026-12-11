// @vitest-environment jsdom
// ED-REPRODUKCIJA-RED: the replay's own window over the mounted player: it opens from the page's button and closes back
// to it, Escape closes the key before the window, and Tab stays inside. Synthetic record: invented filler text only.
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

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
const SESSIONS: ReplaySession[] = [
  { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-10-14T09:00:00.000Z", endedAt: "2026-10-14T09:41:00.000Z" },
  { number: 2, firstIndex: 1, lastIndex: 1, startedAt: "2026-10-15T08:02:00.000Z", endedAt: "2026-10-15T08:30:00.000Z" },
];

async function mount(): Promise<HTMLElement> {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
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

  it("holds the sheet, the bar and the status line, and leaves the sessions on the page", async () => {
    const host = await mount();
    expect(win(host).querySelector(`[role=group][aria-label="${m.controlsLabel}"]`)).not.toBeNull();
    expect(win(host).querySelector("[role=status]")).not.toBeNull();
    const sessions = host.querySelector("#rp-side-sessions")!;
    expect(sessions.closest("[role=dialog]")).toBeNull();
  });

  it("closes the key on the first Escape and the window on the second", async () => {
    const host = await mount();
    open(host);
    const legend = byText(win(host), m.popLegend);
    expect(legend.getAttribute("aria-expanded")).toBe("false");
    act(() => legend.click());
    const key = win(host).querySelector<HTMLElement>("#rp-legend")!;
    expect(key.textContent).toContain(m.popKeyPaste);
    expect(key.textContent).toContain(m.popKeyNoteNote);
    byText(key, m.popClose).focus();
    press("Escape");
    expect(win(host).querySelector("#rp-legend")).toBeNull();
    expect(win(host).hidden).toBe(false);
    expect(document.activeElement).toBe(byText(win(host), m.popLegend));
    press("Escape");
    expect(win(host).hidden).toBe(true);
    expect(document.activeElement).toBe(byText(host, m.popOpen));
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

  it("keeps Tab inside the key while the key is open", async () => {
    const host = await mount();
    open(host);
    act(() => byText(win(host), m.popLegend).click());
    const close = byText(win(host).querySelector<HTMLElement>("#rp-legend")!, m.popClose);
    close.focus();
    expect(press("Tab")).toBe(false);
    expect(document.activeElement).toBe(close);
  });
});
