// NF-NAS-4: the chain and signature decisions of "Zapisnik događaja" over synthetic records (invented ids and filler
// text, no real work or person) and receipts signed here with a throwaway key.
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import type { JcsJsonValue } from "@/domain/forensics/jcs";
import {
  BLOCK_A as A, BLOCK_D as D, buildRecord, RECORD_DOCUMENT_ID as DOC, recordSchema as schema, serverReplayer as server, startNode as start,
  type BuiltRecord, type RecordEdit,
} from "@/client/replay-record/replay-record.fixture";
import { buildRecordV4, typeAtV4 } from "@/client/replay-record/replay-record-v4.fixture";
import { describe, expect, it } from "vitest";

import { bytesToHex } from "../../../student/evidence/log-crypto";
import { b64url, signer, type Signer } from "../../../student/evidence/log.fixture";
import { eventLogMessages as t } from "./messages.hr";
import { checkEventLog, PAGE_SIZE, rowsOf, visibleRows, type EventLogRead, type EventRow, type ReceiptRead } from "./model";

const typeAt = (pos: number, value: string, source?: "paste"): RecordEdit => ({ source, edit: (tr) => { tr.insert(pos, schema.text(value)); } });
const three = () => buildRecord(start, [
  { at: "10:00", until: "10:02", events: [typeAt(17, "X")] },
  { at: "10:05", events: [typeAt(1, "Novo ", "paste")] },
  { at: "10:09", events: [typeAt(17, "Y")] },
]);

async function signed(key: Signer, payloadOver: Record<string, unknown>): Promise<Record<string, unknown>> {
  const payload = {
    receiptSchema: "ductus-submission-receipt-v2", submissionId: "00000000-0000-4000-8000-000000000001", evidenceDomainId: "00000000-0000-4000-8000-00000000d0d0",
    principalId: "00000000-0000-4000-8000-0000000000b1", assignmentId: "00000000-0000-4000-8000-0000000000a1", assignmentVersion: 1,
    documentId: DOC, evidencePackageId: "00000000-0000-4000-8000-0000000000e1", revision: 3, artifactSha256: "ab".repeat(32),
    evidenceHeadSegmentHash: "cd".repeat(32), evidenceRecord: "continuous", requestedAt: "2026-10-20T10:10:00.000000Z",
    dueAt: "2026-12-20T22:00:00.000000Z", afterDeadline: false, signedAt: "2026-10-20T10:10:00.000000Z", ...payloadOver,
  };
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonicalizeJcs(payload as JcsJsonValue))));
  const signature = await key.sign(new Uint8Array([...new TextEncoder().encode("ductus-submission-receipt-v2\n"), ...d]));
  return {
    payload, payloadDigestSha256: bytesToHex(d),
    signature: { algorithm: "Ed25519", keyId: "demo-receipt-key", keyVersion: "1", signatureEncoding: "raw", signatureBase64Url: b64url(signature) },
  };
}

const keysOf = (key: Signer) => [{ algorithm: "Ed25519", keyId: "demo-receipt-key", keyVersion: "1", spki: key.spki }];
const read = (r: BuiltRecord, receipt: ReceiptRead = { kind: "none" }, over: Partial<Extract<EventLogRead, { kind: "ready" }>> = {}) =>
  ({ kind: "ready" as const, segments: r.segments, head: r.head, receipt, ...over });
const withReceipt = async (r: BuiltRecord, over: Record<string, unknown> = {}, key?: Signer): Promise<ReceiptRead> => {
  const k = await signer();
  return { kind: "signed", envelope: await signed(k, { evidenceHeadSegmentHash: r.head!.segmentHash, ...over }), keys: keysOf(key ?? k) };
};

describe("checkEventLog: verified only when the chain and the signed receipt both hold", () => {
  it("an intact chain with a receipt that signs this head is verified, with one row per event", async () => {
    const r = three();
    const log = await checkEventLog(DOC, read(r, await withReceipt(r)));
    expect(log.chain).toEqual({ kind: "intact" });
    expect(log.signature).toEqual({ kind: "verified" });
    expect(log.rows.map((row) => row.sequence)).toEqual([1, 2, 3]);
    expect(log.rows[0]?.time).toBe(t.range("20. listopada 2026. u 12:00", "20. listopada 2026. u 12:02"));
    expect(log.rows[1]?.kind).toBe(t.sources.paste);
    expect(log.rows[0]?.kind).toBe(t.sources.editor);
    expect(log.rows[0]?.steps).toBe(1);
  });

  it("an intact chain without a receipt is intact but not verified", async () => {
    const log = await checkEventLog(DOC, read(three()));
    expect(log.chain.kind).toBe("intact");
    expect(log.signature).toEqual({ kind: "none" });
  });

  it("a receipt changed after signing, or signed by another key, is not verified", async () => {
    const r = three();
    const changed = await withReceipt(r);
    if (changed.kind !== "signed") throw new Error("fixture");
    (changed.envelope as { payload: { revision: number } }).payload.revision = 4;
    expect((await checkEventLog(DOC, read(r, changed))).signature).toEqual({ kind: "failed" });
    const other = await withReceipt(r, {}, await signer());
    expect((await checkEventLog(DOC, read(r, other))).signature).toEqual({ kind: "failed" });
  });

  it("a receipt over an earlier head names the segment it ends at; over another work, none", async () => {
    const r = three();
    expect((await checkEventLog(DOC, read(r, await withReceipt(r, { evidenceHeadSegmentHash: r.hashes[0] })))).signature)
      .toEqual({ kind: "otherHead", segment: 1 });
    expect((await checkEventLog(DOC, read(r, await withReceipt(r, { documentId: "doc-test-drugi" })))).signature)
      .toEqual({ kind: "otherHead", segment: null });
  });

  it("without keys, or without Ed25519 in the browser, the signature is unavailable, never verified", async () => {
    const r = three();
    const receipt = await withReceipt(r);
    if (receipt.kind !== "signed") throw new Error("fixture");
    expect((await checkEventLog(DOC, read(r, { ...receipt, keys: null }))).signature).toEqual({ kind: "unavailable" });
    expect((await checkEventLog(DOC, read(r, receipt), async () => false)).signature).toEqual({ kind: "unavailable" });
    expect((await checkEventLog(DOC, read(r, { kind: "unavailable" }))).signature).toEqual({ kind: "unavailable" });
  });
});

describe("checkEventLog: a broken or unreadable chain is said plainly", () => {
  it("a changed middle segment breaks the chain at its event; nothing from there on is shown and nothing is signed", async () => {
    const r = three();
    const segments = [...r.segments];
    segments[1] = segments[1]!.replace("Novo ", "Nova ");
    const log = await checkEventLog(DOC, read(r, await withReceipt(r), { segments }));
    expect(log.chain.kind).toBe("broken");
    if (log.chain.kind !== "broken") return;
    expect([2, 3]).toContain(log.chain.segment);
    expect(log.chain.event).toBe(log.chain.segment); // one event per segment here
    expect(log.rows).toHaveLength(log.chain.segment - 1);
    expect(log.signature).toBeNull();
  });

  it("segments out of order break the chain", async () => {
    const r = three();
    const segments = [r.segments[0]!, r.segments[2]!, r.segments[1]!];
    const log = await checkEventLog(DOC, read(r, { kind: "none" }, { segments }));
    expect(log.chain).toEqual({ kind: "broken", event: 3, segment: 2 });
    expect(log.rows.map((row) => row.sequence)).toEqual([1]);
  });

  it("a last segment that is not the recorded head is said, with the rows that were read", async () => {
    const r = three();
    const log = await checkEventLog(DOC, read(r, { kind: "none" }, { head: { segmentHash: r.hashes[1]!, segmentCount: 2 } }));
    expect(log.chain).toEqual({ kind: "head" });
    expect(log.rows).toHaveLength(3);
    expect(log.signature).toBeNull();
  });

  it("a record of a v5 work is read like one of a v4 work", async () => {
    for (const version of [4, 5] as const) {
      const r = await buildRecordV4([[typeAtV4(1, "Ogledni")], [typeAtV4(8, " tekst.")]], { documentId: DOC, version });
      const log = await checkEventLog(DOC, { kind: "ready", segments: r.segments, head: r.head, receipt: { kind: "none" } });
      expect([log.chain, log.rows.length]).toEqual([{ kind: "intact" }, 2]);
    }
  });

  it("an unknown step format or an unreadable head is unavailable, never broken", async () => {
    const r = three();
    const segments = [r.segments[0]!.replace("ductus-edit-steps-v1", "ductus-edit-steps-v99"), ...r.segments.slice(1)];
    expect((await checkEventLog(DOC, read(r, { kind: "none" }, { segments }))).chain).toEqual({ kind: "unavailable" });
    const bad = await checkEventLog(DOC, read(r, { kind: "none" }, { head: { segmentHash: "nije-hash", segmentCount: -1 } }));
    expect(["unavailable", "head"]).toContain(bad.chain.kind);
    expect(bad.signature).toBeNull();
  });

  it("a record of another work is not shown", async () => {
    const log = await checkEventLog("doc-test-drugi", read(three()));
    expect(log).toEqual({ chain: { kind: "otherDocument" }, signature: null, notes: [], rows: [] });
  });

  it("a segment that starts from another text is a note on the record, not a break", async () => {
    const elsewhere = server.load({
      schemaVersion: 1,
      nodes: [{ type: "paragraph", id: A, children: [{ type: "text", text: "Drugi tekst.", marks: [] }] }, { type: "paragraph", id: D, children: [] }],
    } as JcsJsonValue);
    const r = buildRecord(start, [{ at: "10:00", events: [typeAt(17, "X")] }, { at: "10:05", from: elsewhere, events: [typeAt(13, "!")] }]);
    const log = await checkEventLog(DOC, read(r));
    expect(log.chain.kind).toBe("intact");
    expect(log.notes).toContainEqual({ kind: "documentBreak", event: 2 });
  });
});

describe("visibleRows", () => {
  const rows: EventRow[] = Array.from({ length: PAGE_SIZE * 2 + 3 }, (_, i) => ({ id: String(i), sequence: i + 1, time: "", kind: "", steps: 1 }));
  it("shows the newest page first, oldest first within it, and a page more on each request", () => {
    expect(visibleRows(rows, 1).map((r) => r.sequence)).toEqual(rows.slice(-PAGE_SIZE).map((r) => r.sequence));
    expect(visibleRows(rows, 2)).toHaveLength(PAGE_SIZE * 2);
    expect(visibleRows(rows, 3)).toHaveLength(rows.length);
    expect(visibleRows(rows, 0)).toHaveLength(PAGE_SIZE);
  });
});

describe("PASTE-IZVOR: the source of a paste in the log", () => {
  const rows = (event: Record<string, unknown>) =>
    rowsOf([{ events: [{ sequence: 1, source: "paste", steps: [], ...event }] }])[0]!.kind;

  it("names an outside clipboard as the editor's observation", () => {
    expect(rows({ pasteExternal: "word" })).toBe(t.pasteExternal.word);
    expect(rows({ pasteExternal: "web" })).toBe(t.pasteExternal.web);
    expect(rows({ pasteExternal: "other" })).toBe(t.pasteExternal.other);
  });

  it("shows an unconfirmed Ductura claim and an unknown class as unobserved", () => {
    expect(rows({ pasteOrigin: { kind: "ductura-document" } })).toBe(t.sources.paste);
    expect(rows({ pasteExternal: "constructor" })).toBe(t.sources.paste);
  });
});

describe("VR-1: a restore of an earlier version in the log", () => {
  /** Two segments of the record; the second ends with a change without an observed source, as the editor writes a restore. */
  const record = (last: "unattributed" | "editor" = "unattributed") => buildRecord(start, [
    { at: "10:00", events: [typeAt(1, "Prvi ")] },
    { at: "10:05", events: [{ ...typeAt(1, "a"), source: "unattributed" }, { ...typeAt(1, "b"), source: last }] },
  ]);
  const mark = { kind: "restore", revision: 2, restoredFromRevision: 1 } as const;
  const kinds = async (r: BuiltRecord, restores?: Record<string, typeof mark>, segments = r.segments) =>
    (await checkEventLog(DOC, read(r, { kind: "none" }, { ...(restores && { restores }), segments }))).rows.map((row) => row.kind);

  it("names the version on the last event of the marked segment only", async () => {
    const r = record();
    expect(await kinds(r, { [r.hashes[1]!]: mark })).toEqual([t.sources.editor, t.sources.unattributed, "vraćena verzija 1"]);
  });

  it("guesses nothing without a mark, or for a mark of a segment that is not here", async () => {
    const r = record();
    const plain = [t.sources.editor, t.sources.unattributed, t.sources.unattributed];
    expect(await kinds(r)).toEqual(plain);
    expect(await kinds(r, { ["ab".repeat(32)]: mark })).toEqual(plain);
  });

  it("keeps the rows and shows no restore when the marked segment ends with typing", async () => {
    const r = record("editor");
    expect(await kinds(r, { [r.hashes[1]!]: mark })).toEqual([t.sources.editor, t.sources.unattributed, t.sources.editor]);
  });

  it("does not soften a broken chain", async () => {
    const r = record();
    const segments = [r.segments[0]!, r.segments[1]!.replace('"b"', '"c"')];
    const log = await checkEventLog(DOC, read(r, { kind: "none" }, { segments, restores: { [r.hashes[1]!]: mark } }));
    expect(log.chain.kind).not.toBe("intact");
    expect(log.rows.every((row) => !row.kind.startsWith("vraćena"))).toBe(true);
  });
});
