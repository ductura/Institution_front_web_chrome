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
type Opened = { documentId?: string; receiptKeys: Record<string, unknown>[]; headSegmentHash?: string | null };
export type CommitRequest = { baseRevision: number; clientTransactionId: string; documentId: string; segments: string[]; document?: string };
export type Accepted = (revision: number, events: CommitEvent[], request: CommitRequest) => void;

/** Signs the receipt of exactly what each commit sent, as the real server does. A retry gets its first receipt again. */
export function receiptSigner() {
  const answered = new Map<string, { receipt: ReturnType<typeof signedReceipt>; revision: number }>();
  const heads = new Map<string, { hash: string; receiptId: string }>();
  return {
    /** The answer of the opening, with this run's key; the work's first receipt follows the segment it names. */
    open<T extends Opened>(work: T): T {
      const id = work.documentId ?? "";
      if (work.headSegmentHash && !heads.has(id)) heads.set(id, { hash: work.headSegmentHash, receiptId: "potvrda-izmisljena-1" });
      return { ...work, receiptKeys: work.receiptKeys.map((key) => ({ ...key, keyId: KEY_ID, keyBase64Url: PUBLIC_KEY })) };
    },
    commit(body: CommitRequest, accepted: Accepted = () => undefined) {
      const known = answered.get(body.clientTransactionId);
      if (known) return { status: "duplicate", duplicate: true, revision: known.revision, receipt: { status: "signed", signedReceipt: known.receipt } };
      const bytes = Buffer.from(body.segments[0]!, "base64");
      const segment = JSON.parse(bytes.toString("utf8")) as { evidenceSchema: string; events: CommitEvent[] };
      const hash = body.clientTransactionId.replace(/^seg-/u, "");
      const revision = body.baseRevision + 1;
      const head = heads.get(body.documentId);
      const receipt = signedReceipt({
        receiptSchema: SCHEMA, receiptId: `potvrda-izmisljena-${revision}`, evidencePackageId: "paket-izmisljeni-zv-1",
        documentId: body.documentId, sessionId: "sesija-izmisljena-zv-1", segmentId: `odsjecak-${revision}`, segmentHash: hash,
        predecessorSegmentHash: head?.hash ?? null, previousReceiptId: head?.receiptId ?? null,
        evidenceSchema: segment.evidenceSchema, evidenceProfileId: "standard-v1",
        sequenceFrom: segment.events[0]!.sequence, sequenceTo: segment.events[segment.events.length - 1]!.sequence,
        eventCount: segment.events.length, payloadBytes: bytes.byteLength, acceptedAt: "2026-11-15T10:00:00.000Z", revision,
        clientTransactionId: body.clientTransactionId, evidenceDomainId: DOMAIN, principalId: "72cd1705-85fc-4754-a382-c2500d038368",
      });
      heads.set(body.documentId, { hash, receiptId: `potvrda-izmisljena-${revision}` });
      answered.set(body.clientTransactionId, { receipt, revision });
      accepted(revision, segment.events, body);
      return { status: "committed", revision, receipt: { status: "signed", signedReceipt: receipt } };
    },
  };
}

/** Sign the actual segment. A retry returns the original receipt without advancing the work. */
export async function signedCommits(page: Page, opened: unknown,
  accepted: (revision: number, events: CommitEvent[], path: string) => void) {
  const signer = receiptSigner();
  // Read at each opening: a spec moves `opened` on in `accepted`, and a reload has to get what the server took.
  await page.route("**/api/v1/evidence/open", (route) => route.fulfill({ json: signer.open(opened as Opened) }));
  // PASTE-IZVOR: a segment that names the source of a paste goes to the paste commit, which answers the same.
  await page.route("**/api/v1/evidence/commit{,/paste}", (route) => {
    const request = route.request();
    return route.fulfill({ json: signer.commit(request.postDataJSON() as CommitRequest,
      (revision, events) => accepted(revision, events, new URL(request.url()).pathname)) });
  });
  // R-139: the point kept before an offered change is the revision the page names. A spec that counts points adds its own route.
  await page.route("**/api/v1/works/*/checkpoints", (route) =>
    route.fulfill({ json: { outcome: "saved", revision: (route.request().postDataJSON() as { expectedRevision: number }).expectedRevision } }));
}
