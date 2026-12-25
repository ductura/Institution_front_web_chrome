// @vitest-environment jsdom
// ARH-R1: the text of the record's first part while the rest is read. It says it is not checked yet, has no player, and
// goes away with a withdrawal, a refusal or the end of the session. Synthetic record: invented filler text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReplayOutcome, ShowBeginning } from "@/client/replay";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";

import { damageWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { n09Messages as m } from "./messages.hr";
import StudentReplay from "./StudentReplay";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Reading = { show: ShowBeginning; answer: (outcome: ReplayOutcome) => void };
const readings = vi.hoisted(() => [] as unknown[]) as Reading[];
vi.mock("@/client/replay", async (original) => ({
  ...(await original<typeof import("@/client/replay")>()),
  loadReplay: vi.fn((_id: string, _current: unknown, _fetcher: unknown, show: ShowBeginning) =>
    new Promise<ReplayOutcome>((answer) => { readings.push({ show, answer }); })),
}));
vi.mock("./usePasteThreshold", () => ({ usePasteThreshold: () => null }));

let root: Root | null = null;
beforeEach(() => {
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
function mount(): HTMLElement {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(h(StudentReplay, { documentId: "00000000-0000-4000-8000-000000000001", session: null })));
  return host;
}
const early = (host: HTMLElement) => host.querySelector<HTMLElement>("[data-replay-beginning]");
const reading = () => readings.at(-1)!;

describe("the first part of a record while the rest is read", () => {
  it("shows the text with the note that it is not checked, and no player", async () => {
    const player = await playerOf();
    const host = mount();
    expect(early(host)).toBeNull();
    act(() => reading().show({ document: player.documentAt(1) }));
    expect(early(host)!.getAttribute("aria-label")).toBe(m.beginningLabel);
    expect(early(host)!.textContent).toContain(m.beginningNote);
    expect(early(host)!.textContent).toContain("Prva.");
    expect(early(host)!.textContent).not.toContain("Druga.");
    expect(host.querySelector("button[data-play], input[type=range], [role=dialog]")).toBeNull();
  });

  it("gives way to the player once the whole record is checked", async () => {
    const player = await playerOf();
    const host = mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    await act(async () => { reading().answer({ kind: "ok", player, sessions: [] }); });
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain(m.beginningNote);
    expect(host.querySelector("button[data-play]")).not.toBeNull();
  });

  it.each(["unavailable", "notFound", "signedOut"] as const)("nothing of it stays, or comes back, after the answer %s", async (kind) => {
    const player = await playerOf();
    const host = mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    await act(async () => { reading().answer({ kind }); });
    act(() => reading().show({ document: player.documentAt(1) }));
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
  });

  it("gives way to the place of the disagreement when the record does not agree (R-73)", async () => {
    const player = await playerOf();
    const host = mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    await act(async () => { reading().answer({ kind: "damaged", part: 2, parts: 2 }); });
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
    expect(host.textContent).toContain(damageWords({ kind: "damaged", part: 2, parts: 2 }));
    expect(host.textContent).not.toContain(messagesHr.replay.unavailable);
    expect(host.querySelector("button[data-play]")).toBeNull();
  });

  it("gives way to a lost connection, named as one, with the work still open to its student (R-203)", async () => {
    const player = await playerOf();
    const host = mount();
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
    const host = mount();
    act(() => reading().show({ document: player.documentAt(1) }));
    act(() => reading().show(null));
    expect(early(host)).toBeNull();
    expect(host.textContent).not.toContain("Prva.");
  });

  it("shows only the loading state for a document it cannot read", () => {
    const host = mount();
    act(() => reading().show({ document: { type: "unknown" } }));
    expect(early(host)).toBeNull();
    expect(host.querySelector("[data-replay-beginning]")).toBeNull();
  });
});
