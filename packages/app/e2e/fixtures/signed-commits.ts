import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";
import type { Page } from "@playwright/test";

// A key pair made for this run only: the opened work names its public half as the receipt key,
// so the invented server can sign real receipts for each commit. No key is kept in the repo.
const { privateKey: SIGNING_KEY, publicKey } = generateKeyPairSync("ed25519");
const KEY_ID = "izmisljeni-kljuc-potvrde-zv-1";
const PUBLIC_KEY = publicKey.export({ format: "der", type: "spki" }).toString("base64url");
const DOMAIN = "d21fe0a3-103c-42e5-a29e-c102f9030af5";

const SCHEMA = "ductus-evidence-receipt-v2";

/** Flat payload with sorted keys: its JCS text (strings, integers and nulls only). */
const jcs = (value: Record<string, unknown>) =>
  `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${JSON.stringify(value[key])}`).join(",")}}`;

function signedReceipt(payload: Record<string, unknown>) {
  const digest = createHash("sha256").update(jcs(payload), "utf8").digest();
  const input = Buffer.concat([Buffer.from(`${SCHEMA}\n`, "utf8"), digest]);
  return {
    payload,
    payloadDigestSha256: digest.toString("hex"),
    signature: {
      algorithm: "Ed25519", keyId: KEY_ID, keyVersion: "1", signatureEncoding: "raw",
      signatureBase64Url: nodeSign(null, input, SIGNING_KEY).toString("base64url"),
    },
  };
}

type CommitEvent = {
  source: string;
  sequence: number;
  steps: unknown;
  pasteExternal?: string;
  pasteOrigin?: { kind: string };
};

/** Sign the actual segment. A retry returns the original receipt without advancing the work. */
export async function signedCommits(page: Page, opened: unknown,
  accepted: (revision: number, events: CommitEvent[], path: string) => void) {
  const answered = new Map<string, { receipt: ReturnType<typeof signedReceipt>; revision: number }>();
  const work = opened as { receiptKeys: Record<string, unknown>[]; headSegmentHash?: string | null };
  const receiptKeys = work.receiptKeys.map((key) => ({ ...key, keyId: KEY_ID, keyBase64Url: PUBLIC_KEY }));
  const stored = work.headSegmentHash;
  let head: { hash: string; receiptId: string } | null = stored ? { hash: stored, receiptId: "potvrda-izmisljena-1" } : null;
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: { ...work, receiptKeys } }));
  // PASTE-IZVOR: a segment that names the source of a paste goes to the paste commit, which answers the same.
  await page.route("**/api/v1/evidence/commit{,/paste}", (route) => {
    const body = route.request().postDataJSON() as { baseRevision: number; clientTransactionId: string; documentId: string; segments: string[] };
    const known = answered.get(body.clientTransactionId);
    if (known) return route.fulfill({ json: { status: "duplicate", duplicate: true, revision: known.revision, receipt: { status: "signed", signedReceipt: known.receipt } } });
    const bytes = Buffer.from(body.segments[0]!, "base64");
    const segment = JSON.parse(bytes.toString("utf8")) as { evidenceSchema: string; events: CommitEvent[] };
    const hash = body.clientTransactionId.replace(/^seg-/u, "");
    const revision = body.baseRevision + 1;
    const first = segment.events[0]!.sequence;
    const last = segment.events[segment.events.length - 1]!.sequence;
    const receipt = signedReceipt({
      receiptSchema: SCHEMA, receiptId: `potvrda-izmisljena-${revision}`, evidencePackageId: "paket-izmisljeni-zv-1",
      documentId: body.documentId, sessionId: "sesija-izmisljena-zv-1", segmentId: `odsjecak-${revision}`, segmentHash: hash,
      predecessorSegmentHash: head?.hash ?? null, previousReceiptId: head?.receiptId ?? null,
      evidenceSchema: segment.evidenceSchema, evidenceProfileId: "standard-v1", sequenceFrom: first, sequenceTo: last,
      eventCount: segment.events.length, payloadBytes: bytes.byteLength, acceptedAt: "2026-11-15T10:00:00.000Z", revision,
      clientTransactionId: body.clientTransactionId, evidenceDomainId: DOMAIN, principalId: "72cd1705-85fc-4754-a382-c2500d038368",
    });
    head = { hash, receiptId: `potvrda-izmisljena-${revision}` };
    answered.set(body.clientTransactionId, { receipt, revision });
    accepted(revision, segment.events, new URL(route.request().url()).pathname);
    return route.fulfill({ json: { status: "committed", revision, receipt: { status: "signed", signedReceipt: receipt } } });
  });
}
