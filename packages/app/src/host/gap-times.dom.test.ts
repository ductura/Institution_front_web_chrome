// @vitest-environment jsdom
// OS-2: one record with a break shows the same break at the same time in the replay, the teacher's summary, the
// student's summary and the receipt. Invented data only.
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { replayStepsFor } from "../../../../src/client/replay";
import { buildReplayPlayer } from "../../../../src/client/replay-record/replay-player";
import { buildRecordV4, V4_START_JCS } from "../../../../src/client/replay-record/replay-record-v4.fixture";
import type { ProcessSummaryV1 } from "../../../../src/client/process-summary.ts";
import type { ReceiptRead } from "../../../../src/components/predaja/ReceiptPanel";
import { N09Player } from "./teacher/n09/ReplayPage";
import { fakeN10Port } from "./teacher/n10/fake-port";
import SummaryPage from "./teacher/n10/SummaryPage";
import { receiptWordsEn } from "./student/submission/receipt-words.en";
import { clockOf } from "./student/submission/steps/time";
import SubmittedReceipt, { type SubmittedPorts } from "./student/submission/receipt/SubmittedReceipt";
import { receiptGaps } from "./student/submission/receipt/given";
import { receiptText as t } from "./student/submission/receipt/messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HASH = "0123456789abcdef".repeat(4);
const BEFORE = "2026-11-05T09:10:00.000Z";
const AFTER = "2026-11-05T10:42:00.000Z";
const OBSERVED = { previousEndedAt: "2026-11-05T11:03:00.000Z", nextStartedAt: "2026-11-05T11:27:00.000Z" };
const SUMMARY = {
  summaryFormat: "ductus-process-summary-v1", recordState: "has_gaps",
  sessions: { evidenceKind: "observed", breakAboveMinutes: 30, count: 1, items: [{ from: BEFORE, to: "2026-11-05T11:40:00.000Z" }] },
  pastes: { evidenceKind: "observed", listedAboveCharacters: 200, smallerCount: 0, listed: [] },
  gaps: { evidenceKind: "observed", items: [OBSERVED] },
  stepsNotReceived: { evidenceKind: "declared", items: [{ previousEndedAt: BEFORE, nextStartedAt: AFTER }] },
} as ProcessSummaryV1;
const receipt = (evidenceRecord: string) => ({
  kind: "potvrdeno",
  receipt: { payload: {
    submissionId: "5b1f0c7e-3d2a-4c8e-9a41-0f6e2d7b8c13", assignmentId: "00000000-0000-4000-8000-0000000000a1", requestedAt: "2026-11-12T20:15:00.123456Z",
    dueAt: "2026-11-12T22:00:00.000000Z", signedAt: "2026-11-12T20:16:00.000000Z", afterDeadline: false,
    documentId: "izmisljeni-dokument-1", evidenceRecord, artifactSha256: HASH, revision: 3, assignmentVersion: 1,
  } },
}) as unknown as Extract<ReceiptRead, { kind: "potvrdeno" }>;
const ports = (revision: number, summary: ProcessSummaryV1 = SUMMARY): SubmittedPorts => ({
  readWork: async () => ({ kind: "ready", documentId: "izmisljeni-dokument-1", revision, snapshot: { hash: HASH, head: "b".repeat(64), submitted: true }, nodes: [{ children: [{ text: "Ogledni tekst." }] }] }) as never,
  readSummary: async () => ({ kind: "ok", summary }),
  listNotes: async () => ({ ok: true, status: 200, body: { notes: [] } }),
  gate: async () => ({ kind: "not_required" }),
  readCode: async () => ({ kind: "unavailable" }),
});

let root: Root | null = null;
async function show(element: ReactElement): Promise<HTMLElement> {
  act(() => root?.unmount());
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(element));
  await act(async () => { for (let i = 0; i < 8; i += 1) await new Promise((done) => setTimeout(done, 0)); });
  return host;
}
const submitted = (port: SubmittedPorts, record = "with_gaps") => show(createElement(SubmittedReceipt, {
  read: receipt(record), retryHref: "/r", workHref: "/w", homeHref: "/", ports: port, onSignIn: () => undefined,
}));
const listed = (host: HTMLElement) => [...host.querySelectorAll("#sb-gaps li")].map((li) => li.textContent);
const DECLARED = "Dio ranijih koraka nije stigao na poslužitelj: između 5. 11. 2026. u 10:10 i 5. 11. 2026. u 11:42.";
const SEEN = "Od verzije 5. 11. 2026. u 12:03 do verzije 5. 11. 2026. u 12:27.";

afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

describe("the gaps of one record", () => {
  it("are the same, with the same times, on the receipt and in the student's and the teacher's summary", async () => {
    const host = await submitted(ports(3));
    expect(host.querySelector("#sb-gaps h3")?.textContent).toBe(t.gapsTitle);
    expect(listed(host)).toEqual([`${SEEN} Vrsta dokaza: opaženo.`, `${DECLARED} Vrsta dokaza: izjavljeno.`]);
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-controls="sb-sum-h"]')!.click());
    const panel = host.querySelector("#sb-sum-h")!.closest("section")!.textContent!;
    for (const line of [SEEN, DECLARED]) expect(panel).toContain(line);

    const teacher = await show(createElement(SummaryPage, { port: fakeN10Port(SUMMARY), documentId: "d1", workHref: "/w", signInHref: "/x" }));
    const rows = teacher.querySelector("#sm-praznine")!.textContent!;
    for (const iso of [BEFORE, AFTER, OBSERVED.previousEndedAt, OBSERVED.nextStartedAt]) expect(rows).toContain(clockOf(iso)!);
  });

  it("stand in the replay at the change whose time the receipt names", async () => {
    const built = await buildRecordV4([[(s) => s.tr.insertText("More", 1)], [(s) => s.tr.insertText(" i", 5)]], { startsAt: [BEFORE, AFTER] });
    const record = {
      startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
      stepsNotReceived: { [built.hashes[1]!]: { statedBy: "client" as const } },
    };
    const player = await buildReplayPlayer(record, replayStepsFor(record)!);
    if (!player.ok) throw new Error(player.reason);
    const marked = player.entries.flatMap((e) => (e.entry === "change" && e.change.stepsNotReceived ? [e.change] : []));
    expect(marked).toHaveLength(1);
    const host = await show(createElement(N09Player, { player, sample: true, sessions: [
      { number: 1, startedAt: BEFORE, endedAt: BEFORE, firstIndex: 0, lastIndex: 0 },
      { number: 2, startedAt: AFTER, endedAt: AFTER, firstIndex: 1, lastIndex: 1 },
    ] }));
    // The break is said at the first change of session 2, and that session starts at the later time of the receipt.
    expect(marked[0]!.index).toBe(2);
    expect(host.querySelector("[data-replay-steps-not-received]")?.textContent).toContain("prije promjene 2 nije zaprimljen");
    const times = () => [...host.querySelectorAll("time")].map((e) => e.textContent);
    expect(times()).toEqual([clockOf(BEFORE)]);
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Sljedeća sesija"]')!.click());
    expect(times()).toEqual([clockOf(AFTER)]);
    expect(DECLARED).toContain(`${clockOf(BEFORE)} i 5. 11. 2026. u ${clockOf(AFTER)}`);
  });
});

describe("the receipt names a gap only from the summary of its own revision", () => {
  it("keeps its own sentence when the work on the server is another revision", async () => {
    const host = await submitted(ports(4));
    expect(listed(host)).toEqual([]);
    expect(host.textContent).toContain(t.gaps);
  });

  it("lists nothing for a record without gaps", async () => {
    const { stepsNotReceived: _, ...rest } = SUMMARY as ProcessSummaryV1 & { stepsNotReceived?: unknown };
    const host = await submitted(ports(3, { ...rest, recordState: "complete", gaps: { ...SUMMARY.gaps, items: [] } } as ProcessSummaryV1), "continuous");
    expect(host.querySelector("#sb-gaps")).toBeNull();
    expect(host.textContent).not.toContain(t.gaps);
  });
});

it("says the same gaps in English, a reversed pair without a range", () => {
  const summary = { ...SUMMARY, gaps: { ...SUMMARY.gaps, items: [OBSERVED, { previousEndedAt: AFTER, nextStartedAt: BEFORE }] } } as ProcessSummaryV1;
  const { at } = receiptWordsEn;
  expect(receiptGaps(summary, receiptWordsEn)).toEqual([
    `From the version of ${at(OBSERVED.previousEndedAt)} to the version of ${at(OBSERVED.nextStartedAt)}. Kind of evidence: observed.`,
    `Before the version of ${at(BEFORE)}. Kind of evidence: observed.`,
    `Some earlier steps did not reach the server: between ${at(BEFORE)} and ${at(AFTER)}. Kind of evidence: declared.`,
  ]);
});
