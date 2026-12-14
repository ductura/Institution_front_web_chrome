// @vitest-environment jsdom
// Review threads on PR #2051: the panel's number lookup stays the same function from step to step (so its cache is kept),
// and "Ponovi" on a grouped deletion plays the whole group. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { N09Player } from "./ReplayPage";
import { n09Messages as m } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("@/client/replay", async (original) => ({ ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(() => new Promise(() => {})) }));

type Seen = { ordinalAt: unknown; current: number | null; onRepeat: (g: unknown) => void };
const seen = vi.hoisted(() => ({ props: [] as Seen[] }));
vi.mock("./PanelChanges", () => ({ PanelChanges: (p: Seen) => { seen.props.push(p); return null; } }));

let root: Root | null = null;
beforeEach(() => {
  seen.props = [];
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);

async function mount(): Promise<HTMLElement> {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")]]);
  const built = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!built.ok) throw new Error(built.reason);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(N09Player, { player: built, sessions: [] })));
  return host;
}
const win = (host: HTMLElement) => host.querySelector<HTMLElement>(`[role=dialog][aria-label="${m.popTitle}"]`)!;
const open = (host: HTMLElement) => act(() => [...host.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === m.popOpen)!.click());
const press = (key: string) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })); });
const playing = (host: HTMLElement) => win(host).querySelector("button[data-play]")!.getAttribute("aria-pressed") === "true";

describe("N09Player: review threads", () => {
  it("passes the panel the same ordinalAt on every step", async () => {
    const host = await mount();
    open(host);
    if (playing(host)) act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    press("ArrowRight");
    press("ArrowRight");
    const currents = new Set(seen.props.map((p) => p.current));
    expect(currents.size).toBeGreaterThan(1);
    expect(new Set(seen.props.map((p) => p.ordinalAt)).size).toBe(1);
  });

  it("plays the whole range of a grouped deletion on \"Ponovi\" and does not stop at one change", async () => {
    const host = await mount();
    open(host);
    if (playing(host)) act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    expect(playing(host)).toBe(false);
    const last = seen.props[seen.props.length - 1]!;
    act(() => last.onRepeat({ first: 2, last: 3, kind: "delete", blockId: "x", session: null, source: "editor", inserted: "", removed: "ab" }));
    expect(playing(host)).toBe(true);
  });

  it("shows a single deletion for a moment and does not start playing", async () => {
    const host = await mount();
    open(host);
    if (playing(host)) act(() => win(host).querySelector<HTMLButtonElement>("button[data-play]")!.click());
    const last = seen.props[seen.props.length - 1]!;
    act(() => last.onRepeat({ first: 2, last: 2, kind: "delete", blockId: "x", session: null, source: "editor", inserted: "", removed: "a" }));
    expect(playing(host)).toBe(false);
  });
});
