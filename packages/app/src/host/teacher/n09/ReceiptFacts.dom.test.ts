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
import { ReceiptFacts } from "./ReceiptFacts";
import { N09Player } from "./ReplayPage";
import { useReplay } from "@/components/replay/ReplayView";

async function sample(role: "student" | "teacher") {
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
  const page = {
    replayFormat: REPLAY_PAGE_FORMAT, segmentCount: 1, head: record.head, from: 0, next: null,
    startDocument: jcsOf(startNode), segments: record.segments, resumeDocuments: {},
  };
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(page));
  const current = () => true;
  const { revision, assignmentId } = payload;
  const outcome = await loadSubmittedVersion(RECORD_DOCUMENT_ID, revision, response, role === "student" ? { role, assignmentId } : { role, assignmentId, studentId: payload.principalId }, current, fetcher);
  if (outcome.kind !== "ok") throw new Error(outcome.kind);
  const work = { assignmentId, documentId: RECORD_DOCUMENT_ID, studentId: payload.principalId, studentName: "Ogledni Student", state: "predano", prevDocumentId: null, nextDocumentId: null };
  return { outcome, payload, response, fetcher, revision, work, page };
}

const toggle = (panel: HTMLDetailsElement, open: boolean) => act(() => {
  panel.open = open;
  panel.dispatchEvent(new Event("toggle"));
});

it("keeps the same receipt cut through both captions, only for the current player and revision", async () => {
  const { outcome, payload, response, fetcher, revision } = await sample("student");
  const check = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ state: "potvrdeno", receipt: response }));
  vi.stubGlobal("fetch", check);
  let allowed = true;
  const current = () => allowed;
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
    toggle(panel, true);
    await vi.waitFor(() => expect(panel.querySelector("dl")).not.toBeNull());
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
    expect(check).toHaveBeenCalledTimes(1);
  } finally { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
});

for (const role of ["student", "teacher"] as const) {
  it(`requires a fresh ${role} receipt after a return, without fetching replay again`, async () => {
    const { outcome: { player }, response, payload, revision, work } = await sample(role);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const denied = vi.fn();
    const check = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", check);
    const current = () => true;
    const queue = (result: Response | Promise<Response>) => {
      if (role === "teacher") check.mockResolvedValueOnce(Response.json(work));
      check.mockImplementationOnce(() => Promise.resolve(result));
    };
    const accepted = (receipt = response) => Response.json({ state: "potvrdeno", receipt });
    const mount = (perspective: "student" | "teacher") => act(() => root.render(h(ReceiptFacts, {
      record: player, revision, role: perspective, current, onDenied: denied,
    })));
    try {
      mount(role === "teacher" ? "student" : "teacher");
      expect(host.querySelector("details")).toBeNull();
      mount(role);
      const panel = host.querySelector("details")!;
      const visible = () => host.textContent?.includes(payload.artifactSha256);
      queue(accepted());
      toggle(panel, true);
      await vi.waitFor(() => expect(visible()).toBe(true));
      expect(check).toHaveBeenCalledTimes(role === "teacher" ? 2 : 1);
      act(() => { window.dispatchEvent(new Event("pageshow")); });
      expect(visible()).toBe(false);
      expect(panel.open).toBe(false);
      queue(new Response(null, { status: 503 }));
      toggle(panel, true);
      await vi.waitFor(() => expect(panel.querySelector("button")).not.toBeNull());
      expect(visible()).toBe(false);
      expect(denied).not.toHaveBeenCalled();
      queue(accepted());
      act(() => panel.querySelector("button")!.click());
      await vi.waitFor(() => expect(visible()).toBe(true));
      act(() => { document.dispatchEvent(new Event("visibilitychange")); });
      expect(visible()).toBe(false);

      // Later revision, same receipt in the role's own history.
      const newer = { ...payload, revision: revision + 1 };
      queue(accepted({ ...response, payload: newer, payloadDigestSha256: sha(canonicalizeJcs(newer)) }));
      const events = [{ kind: "submission", id: payload.submissionId, attempt: 1, submissionId: payload.submissionId, revision,
        at: "2026-10-01T11:00:00.000Z", afterDeadline: false, receipt: response }];
      check.mockResolvedValueOnce(Response.json(role === "student"
        ? { withdrawalAllowed: false, dueAt: "2026-12-20T22:59:00.000Z", events } : { events }));
      toggle(panel, true);
      await vi.waitFor(() => expect(visible()).toBe(true));
      toggle(panel, false);

      let release!: (response: Response) => void;
      queue(new Promise(resolve => { release = resolve; }));
      const before = check.mock.calls.length;
      toggle(panel, true);
      await vi.waitFor(() => expect(check).toHaveBeenCalledTimes(before + (role === "teacher" ? 2 : 1)));
      act(() => { window.dispatchEvent(new Event("pagehide")); });
      queue(new Response(null, { status: 404 }));
      toggle(panel, true);
      await vi.waitFor(() => expect(denied).toHaveBeenCalledWith(player));
      await act(async () => { release(accepted()); });
      expect(visible()).toBe(false);
      toggle(panel, false);

      const changed = { ...payload, evidenceHeadSegmentHash: "e".repeat(64) };
      queue(accepted({ ...response, payload: changed, payloadDigestSha256: sha(canonicalizeJcs(changed)) }));
      toggle(panel, true);
      await vi.waitFor(() => expect(denied).toHaveBeenCalledTimes(2));
      expect(visible()).toBe(false);
      const urls = check.mock.calls.map(([url]) => url instanceof Request ? url.url : String(url));
      expect(urls.filter(url => /submission[-/]history/.test(url))).toHaveLength(1);
      expect(urls.some(url => url.includes("evidence/replay"))).toBe(false);
      expect(urls.every(url => url.includes("/teacher/") === (role === "teacher"))).toBe(true);
    } finally { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
  });
}

it("suspends only the exact opened player, even after retrying the same document and revision", async () => {
  const { payload, revision, response, page } = await sample("student");
  const check = vi.fn<typeof fetch>();
  for (let i = 0; i < 2; i++) {
    check.mockResolvedValueOnce(Response.json({ state: "potvrdeno", receipt: response }));
    check.mockResolvedValueOnce(Response.json(page));
  }
  vi.stubGlobal("fetch", check);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let reader!: ReturnType<typeof useReplay>;
  function Probe() {
    reader = useReplay(RECORD_DOCUMENT_ID, null, { role: "student", assignmentId: payload.assignmentId, revision });
    return h("div", null, reader.outcome.kind);
  }
  try {
    act(() => root.render(h(Probe)));
    await vi.waitFor(() => expect(host.textContent).toBe("ok"));
    const first = reader;
    if (first.outcome.kind !== "ok") throw new Error("Missing first record");
    const old = first.outcome.player;
    act(() => first.retry());
    await vi.waitFor(() => expect(host.textContent).toBe("ok"));
    const second = reader;
    if (second.outcome.kind !== "ok") throw new Error("Missing second record");
    const next = second.outcome.player;
    expect(next).not.toBe(old);
    act(() => first.denyReceipt(old));
    act(() => first.denyReceipt(next));
    act(() => second.denyReceipt(old));
    expect(host.textContent).toBe("ok");
    act(() => second.denyReceipt(next));
    expect(host.textContent).toBe("unavailable");
    expect(check).toHaveBeenCalledTimes(4);
  } finally { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); }
});
