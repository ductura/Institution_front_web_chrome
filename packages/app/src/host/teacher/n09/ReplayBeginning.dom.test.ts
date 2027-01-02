// @vitest-environment jsdom
// ARH-R1: the text of the record's first part while the rest is read. It says it is not checked yet, has no player, and
// goes away with a withdrawal, a refusal or the end of the session. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ENDED_KEY } from "@/client/session-marks";
import type { ReplayOutcome, ShowBeginning } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { damageWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { n09Messages as m } from "./messages.hr";
import StudentReplay from "./StudentReplay";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Reading = { show: ShowBeginning; progress: (done: number, total: number) => void; answer: (outcome: ReplayOutcome) => void };
const recordState = vi.hoisted(() => vi.fn<() => Promise<{ state: "complete" | "unreadable" }>>());
vi.mock("@/client/record-state", () => ({ readRecordState: recordState }));
const readings = vi.hoisted(() => [] as unknown[]) as Reading[];
vi.mock("@/client/replay", async (original) => ({
  ...(await original<typeof import("@/client/replay")>()),
  loadReplay: vi.fn((_id: string, _current: unknown, _fetcher: unknown, show: ShowBeginning, progress: (done: number, total: number) => void) =>
    new Promise<ReplayOutcome>((answer) => { readings.push({ show, progress, answer }); })),
}));
vi.mock("./usePasteThreshold", () => ({ usePasteThreshold: () => null }));

let root: Root | null = null;
beforeEach(() => {
  recordState.mockReset().mockResolvedValue({ state: "complete" });
  readings.length = 0;
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
async function playerOf() {
  const r = await buildRecordV3([[append(" Prva.")], [append(" Druga.")]]);
  const built = await buildReplayPlayer({ startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} }, createBrowserReplayStepsV3());
  if (!built.ok) throw new Error(built.reason);
  return built;
}
async function mount(): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(h(StudentReplay, { documentId: "00000000-0000-4000-8000-000000000001", session: null })));
  return host;
}
const early = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-replay-beginning]");
const reading = () => readings.at(-1)!;

describe("how much of the record is checked (REPRO-BRZINA-WEB, PR C)", () => {
  it("shows a blank sheet before work starts without asking for a record", () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(StudentReplay, { beforeStart: "Rad još nije započet." })));
    expect(host.querySelector("[data-empty-replay] [role=status]")?.textContent).toBe("Rad još nije započet.");
    expect(host.querySelector("[data-work-scroll]")).not.toBeNull();
    expect(host.querySelector("[data-record-limits], input[type=range]")).toBeNull();
    expect(readings).toHaveLength(0);
  });

  const bar = (host: HTMLElement) => host.querySelector("progress");

  it("shows the share in words and as a named bar, never announced, beside the first part", async () => {
    const player = await playerOf();
    const host = await mount();
    expect(bar(host)).toBeNull();
    act(() => reading().progress(0, 250));
    expect(bar(host)!.value).toBe(0);
    act(() => { reading().show({ document: player.documentAt(1) }); reading().progress(101, 250); });
    expect(bar(host)!.value).toBe(40);
    expect(bar(host)!.getAttribute("aria-label")).toBe("Provjera zapisa");
    expect(bar(host)!.closest("p")!.textContent).toContain("Provjereno je 40 % zapisa.");
    expect(bar(host)!.closest("[role=status], [aria-live]")).toBeNull();
    expect(early(host)).not.toBeNull();
  });

  it("goes away with the answer, and a word that comes after it changes nothing", async () => {
    const player = await playerOf();
    const host = await mount();
    act(() => reading().progress(1, 2));
    await act(async () => { reading().answer({ kind: "ok", player, sessions: [] }); });
    act(() => reading().progress(2, 2));
    expect(bar(host)).toBeNull();
  });

  it("a new reading does not begin with the share of the one before", async () => {
    const host = await mount();
    act(() => reading().progress(9, 10));
    await act(async () => { reading().answer({ kind: "unavailable" }); });
    act(() => host.querySelector("button")!.click());
    expect(readings).toHaveLength(2);
    expect(bar(host)).toBeNull();
  });
});

describe("the first part of a record while the rest is read", () => {
  it("does not show the first part while the record check is pending or unreadable", async () => {
    const player = await playerOf();
    let refuse!: () => void;
    recordState.mockReturnValueOnce(new Promise((resolve) => { refuse = () => resolve({ state: "unreadable" }); }));
    const host = await mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    expect(early(host)).toBeNull();
    await act(async () => { refuse(); });
    expect(host.querySelector("[data-record-state]")).not.toBeNull();
    expect(host.textContent).not.toContain("Prva.");
    expect(early(host)).toBeNull();
  });

  it("shows the text with the note that it is not checked, and no player", async () => {
    const player = await playerOf();
    const host = await mount();
    expect(early(host)).toBeNull();
    act(() => reading().show({ document: player.documentAt(1) }));
    expect(early(host)!.getAttribute("aria-label")).toBe(m.beginningLabel);
    expect(early(host)!.textContent).toContain(m.beginningNote);
    expect(host.querySelector("[data-replay-boundary]")).toBeNull();
    expect(early(host)!.textContent).toContain("Prva.");
    expect(early(host)!.textContent).not.toContain("Druga.");
    expect(host.querySelector("button[data-play], input[type=range], [role=dialog]")).toBeNull();
  });

  it("gives way to the player once the whole record is checked", async () => {
    const player = await playerOf();
    const host = await mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    await act(async () => { reading().answer({ kind: "ok", player, sessions: [] }); });
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain(m.beginningNote);
    expect(host.querySelector("button[data-play]")).not.toBeNull();
  });

  it.each(["unavailable", "notFound", "signedOut"] as const)("nothing of it stays, or comes back, after the answer %s", async (kind) => {
    const player = await playerOf();
    const host = await mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    await act(async () => { reading().answer({ kind }); });
    act(() => reading().show({ document: player.documentAt(1) }));
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
  });

  it("gives way to the place of the disagreement when the record does not agree (R-73)", async () => {
    const player = await playerOf();
    const host = await mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    await act(async () => { reading().answer({ kind: "damaged", part: 2, parts: 2 }); });
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
    expect(host.textContent).toContain(damageWords({ kind: "damaged", part: 2, parts: 2 }));
    expect(host.querySelector("[data-replay-boundary]")).toBeNull();
    expect(host.textContent).not.toContain(messagesHr.replay.unavailable);
    expect(host.querySelector("button[data-play]")).toBeNull();
  });

  it("gives way to a lost connection, named as one, with the work still open to its student (R-203)", async () => {
    const player = await playerOf();
    const host = await mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    await act(async () => { reading().answer({ kind: "unavailable", cause: "offline" }); });
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
    expect(host.textContent).toContain(`${messagesHr.replay.offline} ${messagesHr.replay.unavailableStudent}`);
    expect(host.textContent).not.toContain(messagesHr.replay.damaged);
    expect(host.querySelector("button[data-play]")).toBeNull();
  });

  it("is withdrawn when the record changes while it is read", async () => {
    const player = await playerOf();
    const host = await mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    act(() => reading().show(null));
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
  });

  it("shows only the loading state for a document it cannot read", async () => {
    const host = await mount();
    act(() => reading().show({ document: { type: "unknown" } }));
    expect(early(host)).toBeNull();
    expect(host.querySelector("[data-replay-beginning]")).toBeNull();
  });
});

it("removes the student's replay and openings together when another tab ends the session", async () => {
  const player = await playerOf();
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const session = { tag: "student-replay", at: 1 };
  const Openings = () => h("p", { "data-openings": "" }, "Otvaranja rada");
  act(() => root!.render(h(StudentReplay, {
    documentId: "00000000-0000-4000-8000-000000000001", session, Openings, target: { kind: "step", index: 1 },
  })));
  await act(async () => { reading().answer({ kind: "ok", player, sessions: [] }); });
  expect(host.querySelector("[data-rp-window]")?.textContent).toContain("Prva.");
  expect(host.querySelector("[data-openings]")).not.toBeNull();
  const newValue = JSON.stringify([session.tag]);
  localStorage.setItem(ENDED_KEY, newValue);
  try {
    act(() => { window.dispatchEvent(new StorageEvent("storage", { key: ENDED_KEY, newValue })); });
    expect(host.textContent).toContain(messagesHr.replay.signedOut);
    expect(host.querySelector("[data-rp-window]")).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
    expect(host.querySelector("[data-openings]")).toBeNull();
  } finally {
    localStorage.removeItem(ENDED_KEY);
  }
});
