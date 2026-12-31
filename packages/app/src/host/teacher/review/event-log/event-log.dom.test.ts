// @vitest-environment jsdom
// NF-NAS-4: "Zapisnik događaja" as the teacher meets it, over stand-in reads of synthetic records (invented ids,
// filler text) and a receipt signed here with a throwaway key.
import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";
import { goldenInputs } from "@/client/replay-record/golden-inputs.fixture";
import { buildRecord, RECORD_DOCUMENT_ID as DOC, recordSchema as schema, startNode as start, type RecordEdit } from "@/client/replay-record/replay-record.fixture";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { bytesToHex } from "../../../student/evidence/log-crypto";
import { b64url, signer } from "../../../student/evidence/log.fixture";
import EventLogSection from "./EventLogSection";
import { eventLogMessages as t } from "./messages.hr";
import { PAGE_SIZE, type EventLogRead, type ReceiptRead } from "./model";
import type { EventLogCall } from "./read";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const typeAt = (pos: number, value: string): RecordEdit => ({ edit: (tr) => { tr.insert(pos, schema.text(value)); } });
const record = (events = 2) => buildRecord(start, [{ at: "10:00", until: "10:01", events: Array.from({ length: events }, () => typeAt(17, "X")) }]);

async function signedReceipt(headHash: string): Promise<ReceiptRead> {
  const key = await signer();
  const payload = {
    receiptSchema: "ductus-submission-receipt-v2", submissionId: "00000000-0000-4000-8000-000000000001", evidenceDomainId: "00000000-0000-4000-8000-00000000d0d0",
    principalId: "00000000-0000-4000-8000-0000000000b1", assignmentId: "00000000-0000-4000-8000-0000000000a1", assignmentVersion: 1,
    documentId: DOC, evidencePackageId: "00000000-0000-4000-8000-0000000000e1", revision: 1, artifactSha256: "ab".repeat(32),
    evidenceHeadSegmentHash: headHash, evidenceRecord: "continuous", requestedAt: "2026-10-20T10:10:00.000000Z",
    dueAt: "2026-12-20T22:00:00.000000Z", afterDeadline: false, signedAt: "2026-10-20T10:10:00.000000Z",
  };
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalizeJcs(payload as JcsJsonValue))));
  const signature = await key.sign(new Uint8Array([...new TextEncoder().encode("ductus-submission-receipt-v2\n"), ...d]));
  return {
    kind: "signed",
    envelope: { payload, payloadDigestSha256: bytesToHex(d), signature: { algorithm: "Ed25519", keyId: "demo-receipt-key", keyVersion: "1", signatureEncoding: "raw", signatureBase64Url: b64url(signature) } },
    keys: [{ algorithm: "Ed25519", keyId: "demo-receipt-key", keyVersion: "1", spki: key.spki }],
  };
}

describe("Zapisnik događaja", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  // Waits for the state itself, not for a set number of turns: the read and the checks take longer on a loaded machine.
  const settle = async (el: HTMLElement) => {
    const deadline = Date.now() + 4_000;
    while (el.querySelector<HTMLElement>('[data-part="event-log"]')?.dataset.state === "loading") {
      if (Date.now() > deadline) throw new Error("The event log is still loading after 4 s.");
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    }
  };

  const mount = async (answers: EventLogRead[] | (() => Promise<EventLogRead>), { pending = false, documentId = DOC as string } = {}) => {
    const calls: string[] = [];
    const call: EventLogCall = typeof answers === "function" ? answers
      : async (documentId) => { calls.push(documentId); return answers[Math.min(calls.length - 1, answers.length - 1)]!; };
    const el = document.createElement("div");
    document.body.append(el);
    root = createRoot(el);
    await act(async () => { root!.render(h(EventLogSection, { documentId, call })); });
    if (!pending) await settle(el);
    return { el, calls, part: () => el.querySelector<HTMLElement>('[data-part="event-log"]')! };
  };

  it("E19 renders each of the six recorder inputs at its own position in the verified log", async () => {
    const { segments, head } = await goldenInputs();
    const documentId = "ogled-nacina-unosa";
    const { el, calls, part } = await mount([{ kind: "ready", segments, head, receipt: { kind: "none" } }], { documentId });
    expect(calls).toEqual([documentId]);
    expect(part().dataset.chain).toBe("intact");
    const rows = [...el.querySelectorAll("tbody tr")];
    const labels = ["zalijepljeno (izvor nije opažen)", "izrezano", "povučeno i ispušteno (izvor nije opažen)",
      "unos sastavljanjem znakova", "zamjena iz preglednika", "umetnuto iz obrasca Literatura"];
    expect(rows).toHaveLength(labels.length);
    for (const [i, row] of rows.entries()) {
      expect(row.querySelector("th")?.textContent).toBe(String(i + 1));
      expect([...row.querySelectorAll("td")].map(cell => cell.textContent)).toContain(labels[i]);
    }
  });

  it("a receipt that opens with the names is a calm state, not a failed signature (ARH-S8c)", async () => {
    const r = record();
    const { el, part } = await mount([{ kind: "ready", segments: r.segments, head: r.head, receipt: { kind: "withheld" } }]);
    expect(part().dataset.chain).toBe("intact");
    expect(part().dataset.signature).toBe("withheld");
    expect(el.textContent).toContain(t.signatureWithheld);
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it("verified: the chain holds and the receipt signs this head; each event is a row of facts", async () => {
    const r = record();
    const { el, calls, part } = await mount([{ kind: "ready", segments: r.segments, head: r.head, receipt: await signedReceipt(r.head!.segmentHash) }]);
    expect(calls).toEqual([DOC]);
    expect(part().dataset.state).toBe("ready");
    expect(part().dataset.chain).toBe("intact");
    expect(part().dataset.signature).toBe("verified");
    expect(part().dataset.verified).toBe("");
    expect(el.querySelector('[role="status"]')?.textContent).toContain(t.verified);
    const rows = [...el.querySelectorAll("tbody tr")];
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelector("th")?.textContent).toBe("1");
    expect(rows[0]?.textContent).toContain(t.sources.editor);
    expect(el.textContent).toContain("nije dokaz autorstva");
    expect(el.textContent).not.toMatch(/%|vjerojatn|sumnj|neobičn|umjetn/i);
  });

  it("a slow read is waited for, however many turns it takes", async () => {
    const r = record(1);
    const read: EventLogRead = { kind: "ready", segments: r.segments, head: r.head, receipt: { kind: "none" } };
    const { part } = await mount(() => new Promise((resolve) => setTimeout(() => resolve(read), 100)));
    expect(part().dataset.state).toBe("ready");
  });

  it("an intact chain without a signed receipt is never called verified", async () => {
    const r = record();
    const { el, part } = await mount([{ kind: "ready", segments: r.segments, head: r.head, receipt: { kind: "none" } }]);
    expect(part().dataset.chain).toBe("intact");
    expect(part().dataset.verified).toBeUndefined();
    expect(el.textContent).toContain(t.chainIntact);
    expect(el.textContent).toContain(t.signatureNone);
    expect(el.textContent).not.toContain(t.verified);
  });

  it("broken: says at which event, shows the events before it and draws no conclusion", async () => {
    const r = buildRecord(start, [{ at: "10:00", events: [typeAt(17, "X")] }, { at: "10:05", events: [typeAt(17, "Y")] }, { at: "10:09", events: [typeAt(17, "Z")] }]);
    const segments = [r.segments[0]!, r.segments[2]!, r.segments[1]!];
    const { el, part } = await mount([{ kind: "ready", segments, head: r.head, receipt: await signedReceipt(r.head!.segmentHash) }]);
    expect(part().dataset.chain).toBe("broken");
    expect(part().dataset.verified).toBeUndefined();
    expect(el.querySelector('[role="status"]')?.textContent).toContain(t.chainBrokenAt(3, 2));
    expect(el.textContent).toContain(t.noJudgement);
    expect(el.textContent).not.toContain(t.verified);
    expect(el.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("unavailable: says so, is not an empty record, and reads again on retry", async () => {
    const r = record(1);
    const { el, calls, part } = await mount([{ kind: "unavailable" }, { kind: "ready", segments: r.segments, head: r.head, receipt: { kind: "none" } }]);
    expect(part().dataset.state).toBe("unavailable");
    expect(el.querySelector('[role="alert"]')?.textContent).toBe(t.unavailable);
    expect(el.textContent).not.toContain(t.empty);
    expect(el.textContent).not.toContain(t.verified);
    await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === t.retry)!.click(); });
    await settle(el);
    expect(calls).toHaveLength(2);
    expect(part().dataset.state).toBe("ready");
  });

  it("held back with the students' names: says when it opens, is no error and offers no other try (ARH-S8c)", async () => {
    const { el, part } = await mount([{ kind: "withheld" }]);
    expect(part().dataset.state).toBe("withheld");
    expect(el.querySelector('[role="status"]')?.textContent).toBe(t.withheld);
    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelector("button")).toBeNull();
    expect(el.textContent).not.toContain(t.empty);
  });

  it("a chain this browser cannot read is unavailable, not broken", async () => {
    const r = record(1);
    const segments = [r.segments[0]!.replace("ductus-edit-steps-v1", "ductus-edit-steps-v99")];
    const { el, part } = await mount([{ kind: "ready", segments, head: r.head, receipt: { kind: "none" } }]);
    expect(part().dataset.chain).toBe("unavailable");
    expect(el.textContent).toContain(t.chainUnavailable);
    expect(el.querySelector("table")).toBeNull();
  });

  it("a signed-out teacher is told to sign in; loading is not an empty record", async () => {
    const out = await mount([{ kind: "signedOut" }]);
    expect(out.el.querySelector('[role="alert"]')?.textContent).toBe(t.signedOut);
    act(() => root?.unmount());
    const pending = await mount(() => new Promise<EventLogRead>(() => {}), { pending: true });
    expect(pending.part().dataset.state).toBe("loading");
    expect(pending.el.textContent).not.toContain(t.empty);
  });

  it("long records show the newest page and older events on request, by button", async () => {
    const r = record(PAGE_SIZE + 2);
    const { el } = await mount([{ kind: "ready", segments: r.segments, head: r.head, receipt: { kind: "none" } }]);
    expect(el.querySelectorAll("tbody tr")).toHaveLength(PAGE_SIZE);
    expect(el.querySelector("tbody tr th")?.textContent).toBe("3");
    expect(el.querySelector("caption")?.textContent).toContain(t.caption(PAGE_SIZE, PAGE_SIZE + 2));
    await act(async () => { [...el.querySelectorAll("button")].find((b) => b.textContent === t.more)!.click(); });
    expect(el.querySelectorAll("tbody tr")).toHaveLength(PAGE_SIZE + 2);
    expect([...el.querySelectorAll("button")].some((b) => b.textContent === t.more)).toBe(false);
  });
});
