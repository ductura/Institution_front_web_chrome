// @vitest-environment jsdom
// R-203: the student and the teacher read in the same words that the record has a break, is still checked or cannot be
// read; nothing of an unreadable record is shown. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadReplay, type ReplayOutcome } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { recordStateMessages as t } from "../../shared/record-state/messages.hr";
import ReplayPage from "./ReplayPage";
import StudentReplay from "./StudentReplay";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const given = vi.hoisted(() => ({ outcome: null as unknown, answer: null as unknown }));
vi.mock("@/client/replay", async (original) => ({
  ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(async () => given.outcome),
}));
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (id: string) => {
    if (id !== "work.record-state.get") return { ok: false, status: 404, code: "not_found" };
    if (given.answer instanceof Error) throw given.answer;
    return given.answer;
  },
}));
vi.mock("./usePasteThreshold", () => ({ usePasteThreshold: () => null }));

const ID = "00000000-0000-4000-8000-000000000001";
const PAGES = [
  ["student", (documentId = ID) => h(StudentReplay, { documentId, session: null })],
  ["teacher", (documentId = ID) => h(ReplayPage, { documentId, session: null, workHref: "/rad" })],
] as const;
const state = (value: string, affected: unknown = null) => ({ ok: true, status: 200, body: { state: value, affected } });

let root: Root | null = null;
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
  given.outcome = { kind: "unavailable" };
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

async function show(page: () => ReturnType<typeof h>): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(page()));
  await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
  return host;
}
const said = (host: HTMLElement) => host.querySelector("[data-record-state]")?.textContent ?? null;
const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
async function playable(): Promise<ReplayOutcome> {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")]]);
  const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!player.ok) throw new Error(player.reason);
  return { kind: "ok", player, sessions: [] } as unknown as ReplayOutcome;
}

describe.each(PAGES)("the state of the record, %s", (_who, page) => {
  it("never flashes a playable record before the server answers unreadable", async () => {
    given.outcome = await playable();
    let answer!: (value: unknown) => void;
    given.answer = new Promise((resolve) => { answer = resolve; });
    const host = await show(page);
    expect(host.textContent).not.toContain("Prva.");
    await act(async () => { answer(state("unreadable")); });
    expect(said(host)).toBe(t.unreadable);
    expect(host.textContent).not.toContain("Prva.");
  });

  it("withholds the provisional first page during checking until the entire replay is verified", async () => {
    const replay = await playable();
    if (replay.kind !== "ok") throw new Error("fixture");
    let finish!: (value: ReplayOutcome) => void;
    vi.mocked(loadReplay).mockImplementationOnce((_id, _current, _fetcher, showBeginning) => {
      showBeginning?.({ document: replay.player.documentAt(1) });
      return new Promise<ReplayOutcome>(resolve => { finish = resolve; });
    });
    given.answer = state("checking");
    const host = await show(page);
    expect(said(host)).toBe(t.checking);
    expect(host.querySelector("[data-replay-beginning], [data-rp-window]")).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
    await act(async () => finish(replay));
    expect(said(host)).toBe(t.checking);
    expect(host.textContent).toContain("Druga.");
  });

  it.each(["stopped", "gap", "stepsNotReceived"])("withholds a partial replay during checking (%s)", async reason => {
    const replay = await playable();
    if (replay.kind !== "ok") throw new Error("fixture");
    const player = replay.player;
    const entries = reason === "gap" ? [...player.entries, { entry: "gap", beforeIndex: 2, gap: "starts_later" }]
      : player.entries.map(e => reason === "stepsNotReceived" && e.entry === "change"
        ? { ...e, change: { ...e.change, stepsNotReceived: true } } : e);
    given.outcome = { ...replay, player: { ...player, entries, end: reason === "stopped" ? "stopped" : "complete" } };
    given.answer = state("checking");
    const host = await show(page);
    expect(said(host)).toBe(t.checking);
    expect(host.textContent).not.toContain("Prva.");
    expect(host.querySelector("[data-rp-window]")).toBeNull();
  });

  it("keeps a pending check separate from a missing response, even across a work change", async () => {
    given.outcome = await playable();
    given.answer = state("checking");
    const host = await show(page);
    expect(said(host)).toBe(t.checking);
    expect(host.textContent).toContain("Prva.");
    expect(host.querySelector("[data-rp-window] [role=note]")?.textContent).toContain(t.checking);
    expect(host.querySelector("[data-replay-boundary]")).toBeNull();
    given.answer = { ok: false, status: 503, code: "unavailable" };
    await act(async () => root!.render(page("00000000-0000-4000-8000-000000000002")));
    expect(said(host)).toBeNull();
    expect(host.textContent).toContain(messagesHr.replay.unavailable);
    expect(host.textContent).not.toContain("Prva.");
    given.answer = state("complete");
    await act(async () => host.querySelector("button")!.click());
    expect(host.textContent).toContain("Prva.");
  });

  it.each([
    ["a timeout", new Error("TimeoutError")],
    ["an unavailable server", { ok: false, status: 503, code: "unavailable" }],
    ["an unknown work or older server", { ok: false, status: 404, code: "not_found" }],
    ["an unknown answer", state("invented")],
    ["an invalid span", state("incomplete", { from: "2026-11-08T10:45:00.000Z", to: "2026-11-08T10:05:00.000Z" })],
  ])("holds the player after %s, then reads the state again before showing anything", async (_name, answer) => {
    given.outcome = await playable();
    given.answer = answer;
    const host = await show(page);
    expect(said(host)).toBeNull();
    expect(host.textContent).toContain(messagesHr.replay.unavailable);
    expect(host.textContent).not.toContain("Prva.");
    expect(host.querySelector("[data-rp-window], [data-replay-beginning]")).toBeNull();
    const retry = host.querySelector("button")!;
    expect(retry.textContent).toBe(messagesHr.replay.retry);
    given.answer = state("unreadable");
    await act(async () => retry.click());
    expect(said(host)).toBe(t.unreadable);
    expect(host.textContent).not.toContain("Prva.");
    expect(host.querySelector("button")).toBeNull();
  });

  it("ignores an unreadable reply that belongs to a different work", async () => {
    given.outcome = await playable();
    let answer!: (value: unknown) => void;
    given.answer = new Promise((resolve) => { answer = resolve; });
    const host = await show(page);
    given.answer = state("complete");
    await act(async () => root!.render(page("00000000-0000-4000-8000-000000000002")));
    await act(async () => { answer(state("unreadable")); });
    expect(said(host)).toBeNull();
    expect(host.textContent).toContain("Prva.");
  });

  it("names the break from when to when and still shows the record", async () => {
    given.outcome = await playable();
    given.answer = state("incomplete", { from: "2026-11-08T10:05:00.000Z", to: "2026-11-08T10:45:00.000Z" });
    const host = await show(page);
    expect(said(host)).toMatch(/^Zapis ima prekid: od 8\. studenoga 2026\. u \d\d:05 do 8\. studenoga 2026\. u \d\d:45 nije potvrđen\./u);
    expect(host.textContent).toContain("Prva.");
  });

  it("names one minute once", async () => {
    given.answer = state("incomplete", { from: "2026-11-08T10:05:00.000Z", to: "2026-11-08T10:05:00.000Z" });
    expect(said(await show(page))).toMatch(/^Zapis ima prekid: 8\. studenoga 2026\. u \d\d:05 nije potvrđen\./u);
  });

  it("shows nothing of an unreadable record and offers no second try", async () => {
    given.outcome = await playable();
    given.answer = state("unreadable");
    const host = await show(page);
    expect(said(host)).toBe(t.unreadable);
    expect(host.textContent).not.toContain("Prva.");
    expect(host.querySelector("button")).toBeNull();
  });

  it("says that the check is not over", async () => {
    given.answer = state("checking");
    expect(said(await show(page))).toBe(t.checking);
  });

  it("still detects an unreadable record after the twenty fast retries", async () => {
    given.outcome = await playable();
    vi.useFakeTimers();
    try {
      given.answer = state("checking");
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await act(async () => root!.render(page()));
      await act(async () => { await vi.advanceTimersByTimeAsync(20 * 15_000); });
      given.answer = state("unreadable");
      await act(async () => { await vi.advanceTimersByTimeAsync(59_999); });
      expect(said(host)).toBe(t.checking);
      expect(host.textContent).toContain("Prva.");
      expect(host.querySelector("[data-rp-window]")).not.toBeNull();
      await act(async () => { await vi.advanceTimersByTimeAsync(1); });
      expect(said(host)).toBe(t.unreadable);
      expect(host.querySelector("[data-rp-window]")).toBeNull();
      expect(host.textContent).not.toContain("Prva.");
    } finally { vi.useRealTimers(); }
  });

  it("hides the player on a failed follow-up check and resumes polling until a final result", async () => {
    given.outcome = await playable();
    vi.useFakeTimers();
    try {
      given.answer = state("checking");
      const host = document.body.appendChild(document.createElement("div"));
      root = createRoot(host);
      await act(async () => root!.render(page()));
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      expect(said(host)).toBe(t.checking);
      given.answer = { ok: false, status: 503, code: "unavailable" };
      await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
      expect(said(host)).toBeNull();
      expect(host.textContent).toContain(messagesHr.replay.unavailable);
      expect(host.textContent).not.toContain("Prva.");
      given.answer = state("complete");
      await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
      expect(said(host)).toBeNull();
      expect(host.textContent).toContain("Prva.");
      given.answer = state("unreadable");
      await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
      expect(said(host)).toBeNull();
    } finally { vi.useRealTimers(); }
  });

  it.each([
    ["a whole record", state("complete")],
    ["no submission", state("not_submitted")],
    ["no answer", { ok: false, status: 503, code: "unavailable" }],
    ["an older server", { ok: false, status: 404, code: "not_found" }],
    ["a break without its time", state("incomplete")],
    ["a time without a break", state("complete", { from: "2026-11-08T10:05:00.000Z", to: "2026-11-08T10:05:00.000Z" })],
  ])("claims nothing with %s", async (_name, answer) => {
    given.answer = answer;
    expect(said(await show(page))).toBeNull();
  });

  it("says nothing once the session is over", async () => {
    given.outcome = { kind: "signedOut" };
    given.answer = state("unreadable");
    const host = await show(page);
    expect(said(host)).toBeNull();
    expect(host.textContent).toContain(messagesHr.replay.signedOut);
  });
});
