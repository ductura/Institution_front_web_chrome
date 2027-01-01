// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildRecordV4, typeAtV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import type { ReplayOutcome } from "@/client/replay";
import type { SummaryOutcome } from "@/client/process-summary";
import type { SubmittedReplayTarget } from "@/client/replay-record/submitted-replay";
import { damageWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";
import SubmittedReplay from "./SubmittedReplay";
import { submissionsMessages as text } from "./messages.hr";

const reads = vi.hoisted(() => ({ access: vi.fn(), replay: vi.fn(), summary: vi.fn(), watch: vi.fn(), player: vi.fn(), withheld: vi.fn() }));
vi.mock("../review/event-log/read", () => ({ recordWithheld: reads.withheld }));
vi.mock("@/client/teacher-work", () => ({ readTeacherWorkAccess: reads.access }));
vi.mock("@/client/replay-record/submitted-replay", () => ({ loadSubmittedReplay: reads.replay }));
vi.mock("@/client/process-summary", () => ({ fetchProcessSummary: reads.summary }));
vi.mock("@/client/session-end", () => ({ watchSessionEnd: reads.watch }));
vi.mock("../n09/ReplayPage", () => ({ N09Player: (props: { pasteAbove?: number | null }) => {
  return reads.player(props) ?? h("output", { "data-replay-player": true }, props.pasteAbove === null ? "none" : String(props.pasteAbove));
} }));

const { N09Player } = await vi.importActual<typeof import("../n09/ReplayPage")>("../n09/ReplayPage");
const { replay } = messagesHr;
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const target: SubmittedReplayTarget = {
  documentId: "invented-submitted-work", assignmentId: "invented-assignment", studentId: "invented-student", revision: 3, document: "invented-document",
};
const ready: ReplayOutcome = { kind: "ok", sessions: [], player: {
  ok: true, total: 1, entries: [], end: "complete", documentAt: () => null, documentBefore: () => null, paragraphHistory: () => [],
} };
const summary = (above: number): SummaryOutcome => ({ kind: "ok", summary: { pastes: { listedAboveCharacters: above } } } as SummaryOutcome);
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(finish => { resolve = finish; });
  return { promise, resolve };
}
let root: Root;
let host: HTMLDivElement;
let watches: { end: () => void; close: ReturnType<typeof vi.fn> }[];
beforeEach(() => {
  for (const mock of Object.values(reads)) mock.mockReset();
  watches = [];
  reads.access.mockResolvedValue({ kind: "ready", value: { tag: "invented-session", at: 1 } });
  reads.replay.mockResolvedValue(ready);
  reads.summary.mockResolvedValue(summary(200));
  reads.withheld.mockResolvedValue(false);
  reads.watch.mockImplementation((_mark, ended: () => void) => {
    let dead = false;
    const watch = { end: () => { dead = true; ended(); }, close: vi.fn(() => { dead = true; }), ended: () => dead };
    watches.push(watch);
    return watch;
  });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });
const mount = (value = target) => act(() => root.render(h(SubmittedReplay, { key: value.documentId, target: value })));
const settle = async () => act(async () => { await Promise.resolve(); await vi.dynamicImportSettled(); });
async function open() {
  await act(async () => { host.querySelector("button")!.click(); await Promise.resolve(); });
  await settle();
}
const shownThreshold = () => host.querySelector("[data-replay-player]")?.textContent;

describe("the submitted revision shares the verified replay's paste threshold", () => {
  it("reads only after the receipt-bound replay succeeds and forwards the faculty threshold with that exact request guard", async () => {
    const replay = deferred<ReplayOutcome>(), threshold = deferred<SummaryOutcome>();
    reads.replay.mockReturnValue(replay.promise);
    reads.summary.mockReturnValue(threshold.promise);
    mount();
    expect(reads.summary).not.toHaveBeenCalled();
    await open();
    expect(reads.replay).toHaveBeenCalledWith(target, expect.any(Function));
    expect(reads.summary).not.toHaveBeenCalled();
    await act(async () => { replay.resolve(ready); });
    await settle();
    const current = reads.replay.mock.calls[0]![1];
    expect(reads.summary).toHaveBeenCalledExactlyOnceWith(target.documentId, current);
    expect(current()).toBe(true);
    expect(reads.player.mock.lastCall![0]).toMatchObject({ documentId: target.documentId });
    expect(shownThreshold()).toBe("none");
    await act(async () => { threshold.resolve(summary(250)); });
    expect(shownThreshold()).toBe("250");
  });

  it.each(["unavailable", "signedOut", "notFound"] as const)("does not read the threshold after a %s replay", async kind => {
    reads.replay.mockResolvedValue({ kind });
    mount(); await open();
    expect(reads.summary).not.toHaveBeenCalled();
    expect(reads.player).not.toHaveBeenCalled();
  });

  it("a record held back with the names says when it opens, without an error or another try", async () => {
    const asked = deferred<boolean>();
    reads.replay.mockResolvedValue({ kind: "notFound" });
    reads.withheld.mockReturnValue(asked.promise);
    mount(); await open();
    expect(reads.withheld).toHaveBeenCalledWith(target.documentId);
    expect(host.textContent).not.toContain(text.replayUnavailable);
    await act(async () => { asked.resolve(true); });
    expect(host.querySelector('[role="status"]')?.textContent).toBe(text.replayWithheld);
    expect(host.textContent).not.toContain(text.replayUnavailable);
    expect(host.querySelector("button")).toBeNull();
  });

  it("a record that does not agree says where, and is not called a missing one (R-73)", async () => {
    const damaged = { kind: "damaged", part: 2, parts: 3 } as const;
    reads.replay.mockResolvedValue(damaged);
    mount(); await open();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(damageWords(damaged));
    expect(host.querySelector("[data-replay-player]")).toBeNull();
    expect(host.querySelector("button")?.textContent).toContain(text.retry);
  });

  it.each([["offline", replay.offline], ["later", replay.unavailable]] as const)("a reading that failed (%s) does not say that the record is not of this submission (R-203)", async (cause, words) => {
    reads.replay.mockResolvedValue({ kind: "unavailable", cause });
    mount(); await open();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(words);
    expect(host.querySelector("button")?.textContent).toContain(text.retry);
  });

  it("a record that is not there for another reason still says so", async () => {
    reads.replay.mockResolvedValue({ kind: "notFound" });
    mount(); await open();
    expect(host.textContent).toContain(text.replayUnavailable);
    expect(host.textContent).not.toContain(text.replayWithheld);
  });

  it("does not start a summary read when the session ends during replay verification", async () => {
    const replay = deferred<ReplayOutcome>();
    reads.replay.mockReturnValue(replay.promise);
    mount(); await open();
    act(() => watches[0]!.end());
    await act(async () => { replay.resolve(ready); });
    await settle();
    expect(reads.summary).not.toHaveBeenCalled();
    expect(reads.player).not.toHaveBeenCalled();
    expect(reads.replay.mock.calls[0]![1]()).toBe(false);
  });

  it("does not apply an in-flight threshold after the session ends", async () => {
    const threshold = deferred<SummaryOutcome>();
    reads.summary.mockReturnValue(threshold.promise);
    mount(); await open();
    expect(shownThreshold()).toBe("none");
    act(() => watches[0]!.end());
    await act(async () => { threshold.resolve(summary(999)); });
    expect(shownThreshold()).toBeUndefined();
    expect(reads.player.mock.calls.every(([props]) => props.pasteAbove !== 999)).toBe(true);
    expect(reads.summary.mock.calls[0]![1]()).toBe(false);
  });

  it("keeps a dismissed submission's late summary out of the next opened work", async () => {
    const previous = deferred<SummaryOutcome>();
    reads.summary.mockReturnValueOnce(previous.promise).mockResolvedValue(summary(300));
    mount(); await open();
    const previousGuard = reads.summary.mock.calls[0]![1];
    mount({ ...target, documentId: "another-invented-work" }); await open();
    expect(previousGuard()).toBe(false);
    expect(watches[0]!.close).toHaveBeenCalledTimes(1);
    expect(shownThreshold()).toBe("300");
    await act(async () => { previous.resolve(summary(999)); });
    expect(shownThreshold()).toBe("300");
    expect(reads.player.mock.calls.every(([props]) => props.pasteAbove !== 999)).toBe(true);
  });

  it("gives the player the number of the opened submission, so its end is marked as that version", async () => {
    mount(); await open();
    expect(reads.player).toHaveBeenCalled();
    expect(reads.player.mock.calls.every(([props]) => props.submitted === target.revision)).toBe(true);
    mount({ ...target, documentId: "another-invented-work", revision: 7 }); await open();
    expect(reads.player.mock.lastCall![0].submitted).toBe(7);
  });

  it("ends an opened record with what it does not see, as the student's replay does (R-32)", async () => {
    const { segments, head } = await buildRecordV4([[typeAtV4(1, "Ogledni tekst.")]]);
    const player = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    reads.replay.mockResolvedValue({ kind: "ok", sessions: [], player });
    reads.player.mockImplementation((props) => h(N09Player, props));
    act(() => root.render(h(SubmittedReplay, { target, work: "Ogledni rad" })));
    expect(document.querySelector("[data-record-limits]")).toBeNull();
    await open();
    expect(reads.player.mock.lastCall![0].work).toBe("Ogledni rad");
    expect(host.querySelectorAll("[data-replay-story]")).toHaveLength(1);
    expect(host.querySelectorAll("details[data-record-limits]:not([open])")).toHaveLength(1);
  });

  it("keeps the verified player usable when the optional summary is unavailable", async () => {
    reads.summary.mockResolvedValue({ kind: "unavailable" });
    mount(); await open();
    expect(shownThreshold()).toBe("none");
    expect(reads.replay).toHaveBeenCalledTimes(1);
  });
});
