// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { REPLAY_PAGE_FORMAT } from "@/client/replay";
import type { SubmissionReceipt } from "@/client/submission";
import { buildRecord, jcsOf, RECORD_DOCUMENT_ID, recordSchema, sha, startNode } from "@/client/replay-record/replay-record.fixture";
import { loadSubmittedVersion } from "@/client/replay-record/submitted-replay";
import { overviewHr } from "@/components/summary/ProcessSummaryView.messages.hr";
import { N09Player } from "./ReplayPage";

it("keeps the same receipt cut through both captions, only for the current player and revision", async () => {
  const vector = vectors.find(v => v.route === "submission.submit-second.post" && v.name === "submitted")!;
  const { receipt } = vector.response.body as { receipt: SubmissionReceipt };
  const record = buildRecord(startNode, [
    { at: "10:00", events: [{ edit: tr => void tr.insert(17, recordSchema.text("X")) }] },
  ]);
  const payload = {
    ...receipt.payload, documentId: RECORD_DOCUMENT_ID, artifactSha256: sha(jcsOf(record.ends[0]!)),
    evidenceHeadSegmentHash: record.head!.segmentHash,
  };
  const response = { ...receipt, payload, payloadDigestSha256: sha(canonicalizeJcs(payload)) };
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({
    replayFormat: REPLAY_PAGE_FORMAT, segmentCount: 1, head: record.head, from: 0, next: null,
    startDocument: jcsOf(startNode), segments: record.segments, resumeDocuments: {},
  }));
  let allowed = true;
  const current = () => allowed;
  const { revision, assignmentId } = payload;
  const outcome = await loadSubmittedVersion(RECORD_DOCUMENT_ID, revision, response, { role: "student", assignmentId }, current, fetcher);
  if (outcome.kind !== "ok") throw new Error(outcome.kind);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const render = (submitted: number | null, player = outcome.player) =>
    act(() => root.render(h(N09Player, { player, submitted, perspective: "student", replayCurrent: current })));
  const facts = () => host.querySelector<HTMLDetailsElement>("[data-receipt-facts]");
  try {
    render(null);
    expect(facts()).toBeNull();
    render(revision + 1);
    expect(facts()).toBeNull();
    render(revision, { ...outcome.player });
    expect(facts()).toBeNull();
    render(revision);
    const panel = facts()!;
    expect(panel.querySelector("dl")).toBeNull();
    act(() => { panel.open = true; panel.dispatchEvent(new Event("toggle")); });
    const data = () => [...panel.querySelectorAll("dd")].map(node => node.textContent);
    const expected = ["V" + revision, "1", "1", payload.artifactSha256, payload.evidenceHeadSegmentHash];
    expect(data()).toEqual(expected);
    for (const role of ["teacher", "student"] as const) {
      const button = [...host.querySelectorAll<HTMLButtonElement>("button")].find(b => b.textContent === overviewHr[role])!;
      act(() => button.click());
      expect(button.getAttribute("aria-pressed")).toBe("true");
      expect(facts()).toBe(panel);
      expect(data()).toEqual(expected);
      expect(panel.textContent).not.toContain(payload.submissionId);
    }
    allowed = false;
    render(revision);
    expect(facts()).toBeNull();
    expect(fetcher).toHaveBeenCalledTimes(1);
  } finally { act(() => root.unmount()); host.remove(); }
});
