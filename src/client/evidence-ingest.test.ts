// @vitest-environment node
import { createHash, generateKeyPairSync, sign as nodeSign } from "node:crypto";

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { emptyDocument } from "../../packages/editor-core/src/document/document";
import { REVISION_ZERO_V3_SHA256, REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_SHA256 } from "../../packages/editor-core/src/document/document/revision-zero";
import { MAX_DOCUMENT_SNAPSHOT_BYTES } from "../../packages/editor-core/src/document/document/snapshot";
import { MAX_EVIDENCE_SEGMENT_BYTES } from "../../packages/editor-core/src/document/forensics/evidence-chain-v2";
import type { EvidenceReceiptPayloadV2, SignedEvidenceReceiptV2 } from "../../packages/editor-core/src/document/forensics/evidence-receipt";
import type { EvidenceDomainKey } from "../../packages/editor-core/src/document/forensics/evidence-receipt-verifier";
import { loadGoldenVectors } from "../../packages/editor-core/src/document/forensics/golden-vectors/load";
import { canonicalizeJcs } from "../../packages/editor-core/src/document/forensics/jcs";
import { ackedRevision, isRetryable } from "../../packages/editor-core/src/sync/drain";
import { createDrainRunner } from "../../packages/editor-core/src/sync/runner/drain-runner";
import { journalKit } from "../../packages/editor-core/src/sync/runner/evidence-test-kit";

import {
  commitEvidence,
  commitOutcomeFrom,
  commitRouteFor,
  createCommitProtocol,
  createReceiptVerifier,
  decodeBase64,
  encodeBase64,
  openWork,
  openedWorkFrom,
  type CommitProtocol,
  type FetchLike,
} from "./evidence-ingest";

/**
 * F-8 step 3c (DAN-37, plan #178): the client of the evidence routes. Every
 * key is made for the test and every id is invented.
 */

const { receiptV2 } = loadGoldenVectors();
const BASE = receiptV2.accepted[0]!.payload;
const DOC = BASE.documentId;
const DOMAIN = BASE.evidenceDomainId;
const SEGMENT = new TextEncoder().encode('{"izmisljeni":"odsjecak"}');
const SNAPSHOT = new TextEncoder().encode('{"izmisljeni":"dokument"}');
const SEGMENT_HASH = createHash("sha256").update(SEGMENT).digest("hex");

function receiptKey(keyId: string, scope: Partial<EvidenceDomainKey> = {}) {
  const pair = generateKeyPairSync("ed25519");
  const key: EvidenceDomainKey = {
    algorithm: "Ed25519",
    keyId,
    keyVersion: "1",
    encoding: "spki-der",
    keyBase64Url: pair.publicKey.export({ type: "spki", format: "der" }).toString("base64url"),
    evidenceDomainId: DOMAIN,
    purpose: "receipt",
    validFrom: "2026-01-01T00:00:00.000Z",
    validTo: null,
    revokedAt: null,
    ...scope,
  };
  const sign = (over: Partial<EvidenceReceiptPayloadV2>): SignedEvidenceReceiptV2 => {
    const payload = { ...BASE, segmentHash: SEGMENT_HASH, ...over };
    const digest = createHash("sha256").update(canonicalizeJcs(payload), "utf8").digest();
    const input = Buffer.concat([Buffer.from("ductus-evidence-receipt-v2\n"), digest]);
    return {
      payload,
      payloadDigestSha256: digest.toString("hex"),
      signature: {
        algorithm: "Ed25519", keyId, keyVersion: "1", signatureEncoding: "raw",
        signatureBase64Url: nodeSign(null, input, pair.privateKey).toString("base64url"),
      },
    };
  };
  return { key, sign };
}

const trusted = receiptKey("kljuc-izmisljeni-1");

/** createApi sends to the page's own origin; the test runs in node, so it names one. */
const ORIGIN = "https://ductura.example.invalid";
const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
beforeAll(() => { vi.stubGlobal("location", { origin: ORIGIN }); });
afterAll(() => { vi.unstubAllGlobals(); });

function openBody(over: Record<string, unknown> = {}) {
  return {
    status: "opened", documentId: DOC, evidenceProfileId: "profil-izmisljeni", currentRevision: 0,
    documentHash: "a".repeat(64), headSegmentHash: null, lastSequenceTo: 0,
    document: encodeBase64(SNAPSHOT), receiptKeys: [trusted.key], submitted: false, ...over,
  };
}

/** A fetch that answers each call with the next scripted response and records the requests. */
function scripted(...answers: (Response | Error)[]) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetchImpl: FetchLike = async (url, init) => {
    calls.push({ url, init });
    const next = answers.shift();
    if (next === undefined) throw new Error("unexpected request");
    if (next instanceof Error) throw next;
    return next;
  };
  return { calls, fetchImpl };
}

const json = (status: number, body: unknown) => Response.json(body, { status });
const unreadableJson = (status: number) => new Response("{", { status, headers: { "content-type": "application/json" } });
const committed = (status: "committed" | "duplicate", revision: number, signedReceipt: unknown) =>
  json(200, { status, revision, receipt: { status: "signed", signedReceipt } });
/** The answer of protocol 2 while the worker has not signed yet (4.13 t. 9, #1758). */
const pending = (status: "committed" | "duplicate", revision: number) =>
  Response.json({ status, revision, receipt: { status: "pending_signature" } }, { status: 202, headers: { "retry-after": "2" } });
const protocolsOf = (calls: { init: RequestInit }[]) =>
  calls.map(({ init }) => (init.headers as Record<string, string>)["ductus-protocol"]);

const INPUT = { documentId: DOC, clientTransactionId: BASE.clientTransactionId, baseRevision: 0, segment: SEGMENT, document: SNAPSHOT };

describe("F-8 3c: the commit envelope", () => {
  it("sends the exact bytes as padded base64 in a closed envelope with the protocol header", async () => {
    const { calls, fetchImpl } = scripted(committed("committed", BASE.revision, trusted.sign({})));
    await commitEvidence(INPUT, fetchImpl);
    const [{ url, init }] = calls as [{ url: string; init: RequestInit }];
    expect(url).toBe(`${ORIGIN}/api/v1/evidence/commit`);
    expect(init).toMatchObject({ method: "POST", redirect: "manual" });
    expect(init.headers).toEqual({ "content-type": "application/json", "ductus-protocol": "2" });
    const body = JSON.parse(init.body as string);
    expect(Object.keys(body).sort()).toEqual(["baseRevision", "clientTransactionId", "document", "documentId", "segments"]);
    expect(decodeBase64(body.segments[0])).toEqual(SEGMENT);
    expect(decodeBase64(body.document)).toEqual(SNAPSHOT);
    expect(body.segments).toHaveLength(1);
  });

  it("keeps a segment or snapshot over its limit and a malformed key on the device", async () => {
    const { calls, fetchImpl } = scripted();
    const big = (n: number) => new Uint8Array(n + 1);
    expect(await commitEvidence({ ...INPUT, segment: big(MAX_EVIDENCE_SEGMENT_BYTES) }, fetchImpl)).toEqual({ status: "too_large" });
    expect(await commitEvidence({ ...INPUT, document: big(MAX_DOCUMENT_SNAPSHOT_BYTES) }, fetchImpl)).toEqual({ status: "too_large" });
    expect(await commitEvidence({ ...INPUT, clientTransactionId: "" }, fetchImpl)).toEqual({ status: "invalid_client_transaction_id" });
    expect(calls).toEqual([]);
  });

  it("sends the resolution of a kept conflict as a closed field, and keeps a malformed one on the device (KR-V4-RESOLUTION)", async () => {
    const resolution = { kind: "keep_local", conflictBaseRevision: 2 } as const;
    const { calls, fetchImpl } = scripted(committed("committed", BASE.revision, trusted.sign({})));
    await commitEvidence({ ...INPUT, baseRevision: 5, resolution }, fetchImpl);
    const body = JSON.parse(calls[0]!.init.body as string);
    expect(Object.keys(body).sort()).toEqual(["baseRevision", "clientTransactionId", "document", "documentId", "resolution", "segments"]);
    expect(body.resolution).toEqual({ kind: "keep_local", conflictBaseRevision: 2 });

    const none = scripted();
    const bad: unknown[] = [
      { kind: "keep_local", conflictBaseRevision: 5 },
      { kind: "keep_local", conflictBaseRevision: -1 },
      { kind: "keep_local", conflictBaseRevision: 1.5 },
      { kind: "keep_server", conflictBaseRevision: 0 },
      { kind: "keep_local", conflictBaseRevision: 0, device: "x" },
      { kind: "keep_local" },
    ];
    for (const value of bad) {
      const input = { ...INPUT, baseRevision: 5, resolution: value } as Parameters<typeof commitEvidence>[0];
      expect(await commitEvidence(input, none.fetchImpl)).toEqual({ status: "invalid" });
    }
    expect(none.calls).toEqual([]);
  });

  it("a refusal before the body sends the same resolution once more, never a second one (SRV txid_reused)", async () => {
    const resolution = { kind: "keep_local", conflictBaseRevision: 0 } as const;
    const { calls, fetchImpl } = scripted(json(426, { status: "upgrade_required" }), committed("committed", BASE.revision, trusted.sign({})));
    await commitEvidence({ ...INPUT, baseRevision: 1, resolution }, fetchImpl);
    expect(calls).toHaveLength(2);
    expect(calls[1]!.init.body).toBe(calls[0]!.init.body);
    expect(JSON.parse(calls[1]!.init.body as string).resolution).toEqual(resolution);
  });

  it("round-trips bytes of every value through base64 and refuses a second spelling", () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(decodeBase64(encodeBase64(bytes))).toEqual(bytes);
    expect(decodeBase64("QQ")).toBeNull();
    expect(decodeBase64("QR==")).toBeNull();
    expect(decodeBase64("QQ==\n")).toBeNull();
  });

  it("preserves every byte of a large document across base64 chunks and both padding lengths", () => {
    for (const length of [240_001, 240_002]) {
      const bytes = Uint8Array.from({ length }, (_, i) => i % 256);
      const encoded = Buffer.from(bytes).toString("base64");
      expect(decodeBase64(encoded)).toEqual(bytes);
      expect(encodeBase64(bytes)).toBe(encoded);
    }
  });
});

describe("ED-D-VEZA: a v4 segment goes to the v4 commit (SRV #1314)", () => {
  const segmentOf = (evidenceSchema: string) =>
    new TextEncoder().encode(JSON.stringify({ evidenceSchema, izmisljeni: "odsjecak" }));
  const V4_INPUT = { ...INPUT, segment: segmentOf("ductus-evidence-segment-v4") };
  const state = { currentRevision: 4, documentHash: "b".repeat(64), headSegmentHash: null, lastSequenceTo: 3 };

  it("sends a v4 segment to /evidence/commit/v4 in the same envelope, and reads its receipt as before", async () => {
    const { calls, fetchImpl } = scripted(committed("committed", BASE.revision, trusted.sign({})));
    expect(await commitEvidence(V4_INPUT, fetchImpl)).toMatchObject({ status: "committed", revision: BASE.revision });
    const [{ url, init }] = calls as [{ url: string; init: RequestInit }];
    expect(url).toBe(`${ORIGIN}/api/v1/evidence/commit/v4`);
    expect(init).toMatchObject({ method: "POST", redirect: "manual" });
    expect(init.headers).toEqual({ "content-type": "application/json", "ductus-protocol": "2" });
    const body = JSON.parse(init.body as string);
    expect(Object.keys(body).sort()).toEqual(["baseRevision", "clientTransactionId", "document", "documentId", "segments"]);
    expect(decodeBase64(body.segments[0])).toEqual(V4_INPUT.segment);
  });

  it("sends every other segment to /evidence/commit, as before", async () => {
    for (const segment of [
      segmentOf("ductus-evidence-segment-v3"), segmentOf("ductus-evidence-segment-v2"), segmentOf("DUCTUS-EVIDENCE-SEGMENT-V4"),
      SEGMENT, new TextEncoder().encode('["ductus-evidence-segment-v4"]'), Uint8Array.of(0xff, 0xfe),
    ]) {
      expect(commitRouteFor(segment)).toBe("evidence.commit.post");
      const { calls, fetchImpl } = scripted(committed("committed", BASE.revision, trusted.sign({})));
      await commitEvidence({ ...INPUT, segment }, fetchImpl);
      expect(calls[0]!.url).toBe(`${ORIGIN}/api/v1/evidence/commit`);
    }
    expect(commitRouteFor(V4_INPUT.segment)).toBe("evidence.commit-four.post");
  });

  it("carries the resolution of a kept conflict to the v4 commit too", async () => {
    const resolution = { kind: "keep_local", conflictBaseRevision: 2 } as const;
    const { calls, fetchImpl } = scripted(committed("committed", BASE.revision, trusted.sign({})));
    await commitEvidence({ ...V4_INPUT, baseRevision: 5, resolution }, fetchImpl);
    expect(calls[0]!.url).toBe(`${ORIGIN}/api/v1/evidence/commit/v4`);
    expect(JSON.parse(calls[0]!.init.body as string).resolution).toEqual(resolution);
  });

  it("refused before the body under 2, the same bytes go to the same v4 route once more under 1", async () => {
    const { calls, fetchImpl } = scripted(json(426, { status: "upgrade_required" }), committed("committed", BASE.revision, trusted.sign({})));
    expect(await commitEvidence(V4_INPUT, fetchImpl)).toMatchObject({ status: "committed", revision: BASE.revision });
    expect(calls.map((c) => c.url)).toEqual([`${ORIGIN}/api/v1/evidence/commit/v4`, `${ORIGIN}/api/v1/evidence/commit/v4`]);
    expect(protocolsOf(calls)).toEqual(["2", "1"]);
    expect(calls[1]!.init.body).toBe(calls[0]!.init.body);
  });

  it.each([
    [409, { status: "stale_base", ...state }, { status: "stale_base", currentRevision: 4 }],
    [409, { status: "chain_conflict", ...state }, { status: "stale_base", currentRevision: 4 }],
    [409, { status: "txid_reused" }, { status: "txid_reused" }],
    [409, { status: "not_accepting" }, { status: "not_found" }],
    [422, { status: "invalid" }, { status: "invalid_document" }],
    [422, { status: "document_mismatch" }, { status: "invalid_document" }],
    [413, { status: "too_large" }, { status: "too_large" }],
    [401, { status: "unauthenticated" }, { status: "unauthenticated" }],
    [503, { status: "unavailable", stage: "signing" }, { status: "transport_error" }],
    [408, { status: "timeout" }, { status: "transport_error" }],
  ])("answers HTTP %i %j as the commit route does: %j", async (http, body, expected) => {
    const { fetchImpl } = scripted(json(http, body));
    expect(await commitEvidence(V4_INPUT, fetchImpl)).toEqual(expected);
    expect(await commitEvidence(INPUT, scripted(json(http, body)).fetchImpl)).toEqual(expected);
  });

  it("reads an error body only when it is exactly one the commit route declares", async () => {
    const extra = { status: "stale_base", ...state, extra: 1 };
    expect(await commitEvidence(V4_INPUT, scripted(json(409, extra)).fetchImpl)).toEqual({ status: "invalid" });
    expect(await commitEvidence(INPUT, scripted(json(409, extra)).fetchImpl)).toEqual({ status: "invalid" });
  });
});

describe("F-8 3c: every answer of 4.13 t. 4 as a drain outcome", () => {
  const state = { currentRevision: 4, documentHash: "b".repeat(64), headSegmentHash: null, lastSequenceTo: 3 };
  it.each([
    [409, { status: "stale_base", ...state }, { status: "stale_base", currentRevision: 4 }],
    [409, { status: "chain_conflict", ...state }, { status: "stale_base", currentRevision: 4 }],
    [409, { status: "not_continuous", ...state }, { status: "stale_base", currentRevision: 4 }],
    [409, { status: "stale_base" }, { status: "invalid" }],
    [409, { status: "txid_reused" }, { status: "txid_reused" }],
    [422, { status: "invalid" }, { status: "invalid_document" }],
    [422, { status: "document_mismatch" }, { status: "invalid_document" }],
    [413, { status: "too_large" }, { status: "too_large" }],
    [404, { status: "not_found" }, { status: "not_found" }],
    [409, { status: "not_accepting" }, { status: "not_found" }],
    [401, { status: "unauthenticated" }, { status: "unauthenticated" }],
    [503, { status: "unavailable", stage: "signing" }, { status: "transport_error" }],
    [502, null, { status: "transport_error" }],
    [408, { status: "timeout" }, { status: "transport_error" }],
    [408, { status: "committed" }, { status: "invalid" }],
    [426, { status: "upgrade_required" }, { status: "invalid" }],
    [404, { status: "unauthenticated" }, { status: "invalid" }],
    [200, { status: "stale_base", currentRevision: 1 }, { status: "invalid" }],
    [200, { status: "committed", revision: 1 }, { status: "invalid" }],
    [200, { status: "signed_by_proxy" }, { status: "invalid" }],
    [400, { status: "bad_request" }, { status: "invalid" }],
  ])("HTTP %i %j → %j", (http, body, expected) => {
    expect(commitOutcomeFrom(http, body)).toEqual(expected);
  });

  it("a lost answer is a transport error, never a refusal", async () => {
    const { fetchImpl } = scripted(new TypeError("Failed to fetch"));
    expect(await commitEvidence(INPUT, fetchImpl)).toEqual({ status: "transport_error" });
    const cut = scripted(new Response("<html>", { status: 504 }));
    expect(await commitEvidence(INPUT, cut.fetchImpl)).toEqual({ status: "transport_error" });
    const garbled = scripted(new Response("{", { status: 200 }));
    expect(await commitEvidence(INPUT, garbled.fetchImpl)).toEqual({ status: "invalid" });
  });
});

describe("DAN-595: the 202 answer of protocol 2 as a drain outcome", () => {
  const PENDING = { status: "pending_signature" };
  const SIGNED = { status: "signed", signedReceipt: { payload: {}, signature: {} } };
  const at = (revision: unknown, receipt: unknown = PENDING) => ({ status: "committed", revision, receipt });
  const INVALID = { status: "invalid" };
  it.each([
    ["committed, pending, under 2", 202, at(3), "2", { status: "committed", revision: 3, receipt: PENDING }],
    ["duplicate, pending, under 2", 202, { ...at(3), status: "duplicate" }, "2", { status: "duplicate", revision: 3, receipt: PENDING }],
    ["pending to a request under 1", 202, at(3), "1", INVALID],
    ["a signed receipt in a 202", 202, at(3, SIGNED), "2", INVALID],
    ["pending that also carries signedReceipt", 202, at(3, { ...PENDING, signedReceipt: {} }), "2", INVALID],
    ["no receipt", 202, { status: "committed", revision: 3 }, "2", INVALID],
    ["an unknown receipt status", 202, at(3, { status: "queued" }), "2", INVALID],
    ["revision 0", 202, at(0), "2", INVALID],
    ["a fractional revision", 202, at(2.5), "2", INVALID],
    ["a negative revision", 202, at(-1), "2", INVALID],
    ["an unsafe revision", 202, at(2 ** 53), "2", INVALID],
    ["a revision as text", 202, at("3"), "2", INVALID],
    ["stale_base", 202, { status: "stale_base", currentRevision: 1 }, "2", INVALID],
    ["an unknown status", 202, { status: "pending", revision: 3, receipt: PENDING }, "2", INVALID],
    ["no body", 202, undefined, "2", INVALID],
    ["an array", 202, [at(3)], "2", INVALID],
    ["pending in a 200 under 2", 200, at(3), "2", INVALID],
    ["pending in a 200 under 1", 200, { ...at(3), status: "duplicate" }, "1", INVALID],
  ])("HTTP %#: %s", (_name, http, body, protocol, expected) => {
    const outcome = commitOutcomeFrom(http as number, body, protocol as "1" | "2");
    expect(outcome).toEqual(expected);
    // Pending is repeated by itself and never acknowledged; nothing else in this table is either.
    expect(isRetryable(outcome)).toBe(expected !== INVALID);
    expect(ackedRevision(outcome)).toBeNull();
  });

  it("a signed receipt is read alike under either protocol", () => {
    const body = at(3, SIGNED);
    expect(commitOutcomeFrom(200, body, "2")).toEqual(commitOutcomeFrom(200, body, "1"));
    expect(commitOutcomeFrom(200, body, "2")).toMatchObject({ receipt: { status: "signed" } });
  });
});

describe("DAN-595: the Ductus-Protocol header", () => {
  const upgrade = () => json(426, { status: "upgrade_required" });

  it("refused before the body was read, the same bytes go out once more under 1", async () => {
    const { calls, fetchImpl } = scripted(upgrade(), committed("committed", BASE.revision, trusted.sign({})));
    expect(await commitEvidence(INPUT, fetchImpl)).toMatchObject({ status: "committed", revision: BASE.revision });
    expect(protocolsOf(calls)).toEqual(["2", "1"]);
    expect(calls[1]!.init.body).toBe(calls[0]!.init.body);
  });

  it("one refusal keeps the transport on 1, and a 426 under 1 is not repeated", async () => {
    const protocol: CommitProtocol = createCommitProtocol();
    const { calls, fetchImpl } = scripted(upgrade(), json(503, { status: "unavailable", stage: "repository" }), upgrade());
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toEqual({ status: "transport_error" });
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toEqual({ status: "invalid" });
    expect(protocolsOf(calls)).toEqual(["2", "1", "1"]);
  });

  it("only upgrade_required changes the protocol: a lost answer, a 503, a 202 or another 426 keep it", async () => {
    const protocol = createCommitProtocol();
    const { calls, fetchImpl } = scripted(
      new TypeError("offline"), json(503, { status: "unavailable", stage: "signing" }), pending("committed", 3),
      json(426, { status: "forbidden" }), new Response("", { status: 426 }), pending("duplicate", 3),
    );
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toEqual({ status: "transport_error" });
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toEqual({ status: "transport_error" });
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toMatchObject({ receipt: { status: "pending_signature" } });
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toEqual({ status: "invalid" });
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toEqual({ status: "invalid" });
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toMatchObject({ status: "duplicate" });
    expect(protocolsOf(calls)).toEqual(["2", "2", "2", "2", "2", "2"]);
  });

  /** A server that answers only when the test says so, oldest request first, so requests can overlap. */
  function held() {
    const calls: { url: string; init: RequestInit }[] = [];
    const waiting: ((answer: Response | Error) => void)[] = [];
    const fetchImpl: FetchLike = (url, init) => {
      calls.push({ url, init });
      return new Promise((resolve, reject) => {
        waiting.push((answer) => (answer instanceof Error ? reject(answer) : resolve(answer)));
      });
    };
    const answer = (next: Response | Error) => waiting.shift()!(next);
    const sent = async (count: number) => {
      await vi.waitFor(() => expect(calls).toHaveLength(count));
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(calls).toHaveLength(count);
    };
    return { calls, fetchImpl, answer, sent };
  }
  const OTHER_WORK = { ...INPUT, documentId: "dokument-izmisljeni-2", clientTransactionId: "tx-izmisljena-druga" };

  it("two works that send before the first answer pay one 426: the second waits for it, then goes under 1 (QA c.6731112408)", async () => {
    const protocol = createCommitProtocol();
    const server = held();
    const first = commitEvidence(INPUT, server.fetchImpl, protocol);
    const second = commitEvidence(OTHER_WORK, server.fetchImpl, protocol);
    await server.sent(1);
    server.answer(upgrade());
    await server.sent(3);
    expect(protocolsOf(server.calls)).toEqual(["2", "1", "1"]);
    expect(server.calls[1]!.init.body).toBe(server.calls[0]!.init.body);
    server.answer(json(503, { status: "unavailable", stage: "repository" }));
    server.answer(json(503, { status: "unavailable", stage: "repository" }));
    expect(await first).toEqual({ status: "transport_error" });
    expect(await second).toEqual({ status: "transport_error" });
    expect(protocol.version).toBe("1");
  });

  it.each([
    ["a lost answer", () => new TypeError("offline")],
    ["a 503", () => json(503, { status: "unavailable", stage: "repository" })],
    ["a 403 from the origin check", () => json(403, { status: "forbidden" })],
  ])("%s to the first 2 settles nothing: the waiting send asks under 2 itself, one at a time", async (_, unsettled) => {
    const protocol = createCommitProtocol();
    const server = held();
    const first = commitEvidence(INPUT, server.fetchImpl, protocol);
    const second = commitEvidence(OTHER_WORK, server.fetchImpl, protocol);
    await server.sent(1);
    server.answer(unsettled());
    await first;
    await server.sent(2);
    server.answer(upgrade());
    await server.sent(3);
    server.answer(json(503, { status: "unavailable", stage: "repository" }));
    expect(await second).toEqual({ status: "transport_error" });
    expect(protocolsOf(server.calls)).toEqual(["2", "2", "1"]);
  });

  it("once the server has answered 2, sends of the tab go out side by side under 2", async () => {
    const protocol = createCommitProtocol();
    const server = held();
    const opening = commitEvidence(INPUT, server.fetchImpl, protocol);
    await server.sent(1);
    server.answer(pending("committed", BASE.revision));
    expect(await opening).toMatchObject({ receipt: { status: "pending_signature" } });
    const first = commitEvidence(INPUT, server.fetchImpl, protocol);
    const second = commitEvidence(OTHER_WORK, server.fetchImpl, protocol);
    await server.sent(3);
    expect(protocolsOf(server.calls)).toEqual(["2", "2", "2"]);
    server.answer(pending("duplicate", BASE.revision));
    server.answer(pending("committed", BASE.revision));
    expect(await first).toMatchObject({ status: "duplicate" });
    expect(await second).toMatchObject({ status: "committed" });
  });

  it("the open route stays on protocol 1", async () => {
    const { calls, fetchImpl } = scripted(json(200, openBody()));
    await openWork(ASSIGNMENT, fetchImpl);
    expect(protocolsOf(calls)).toEqual(["1"]);
  });
});

describe("F-8 3c: the open route", () => {
  it("reads the work, its snapshot bytes and the domain of its receipt keys", async () => {
    const { calls, fetchImpl } = scripted(json(200, openBody()));
    const opened = await openWork(ASSIGNMENT, fetchImpl);
    expect(opened).toMatchObject({ status: "opened", work: { documentId: DOC, evidenceDomainId: DOMAIN, document: SNAPSHOT } });
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ assignmentId: ASSIGNMENT });
  });

  // DAN-331 (F-137): start goes on the wire only when the caller asks for it.
  it.each([
    [undefined, { assignmentId: ASSIGNMENT }],
    [{}, { assignmentId: ASSIGNMENT }],
    [{ start: false }, { assignmentId: ASSIGNMENT }],
    [{ start: true }, { assignmentId: ASSIGNMENT, start: true }],
  ] as const)("with options %j sends %j", async (options, sent) => {
    const { calls, fetchImpl } = scripted(json(200, openBody()));
    await openWork(ASSIGNMENT, fetchImpl, options);
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual(sent);
  });

  it.each([
    ["an unknown key", openBody({ package: "x" })],
    ["a missing key", Object.fromEntries(Object.entries(openBody()).filter(([key]) => key !== "headSegmentHash"))],
    ["no receipt key", openBody({ receiptKeys: [] })],
    ["keys of two domains", openBody({ receiptKeys: [trusted.key, { ...trusted.key, keyId: "k2", evidenceDomainId: "druga" }] })],
    ["a checkpoint key", openBody({ receiptKeys: [{ ...trusted.key, purpose: "checkpoint" }] })],
    ["a snapshot in a second spelling", openBody({ document: "QR==" })],
    ["a fractional revision", openBody({ currentRevision: 1.5 })],
    ["a short hash", openBody({ documentHash: "a" })],
    // #733: the profile rule of the journal and segment v2.
    ["a profile of only spaces", openBody({ evidenceProfileId: "   " })],
    ["a profile of 121 UTF-16 units", openBody({ evidenceProfileId: "p".repeat(121) })],
    ["a profile with a lone surrogate", openBody({ evidenceProfileId: "profil-\uD83D" })],
    // DAN-289 O2: never submitted: false by assumption.
    ["no submitted", Object.fromEntries(Object.entries(openBody()).filter(([key]) => key !== "submitted"))],
    ["submitted as a string", openBody({ submitted: "false" })],
    ["submitted as a number", openBody({ submitted: 0 })],
    ["submitted as null", openBody({ submitted: null })],
    ["submitted with an extra key", openBody({ submittedAt: "2026-10-25T10:00:00.000Z" })],
    ["schemaVersion outside 1..3", openBody({ schemaVersion: 4 })],
    ["schemaVersion as a string", openBody({ schemaVersion: "1" })],
    ["a short revisionZeroHash", openBody({ revisionZeroHash: "a" })],
    ["revisionZeroHash as null", openBody({ revisionZeroHash: null })],
  ])("refuses %s", (_name, body) => {
    expect(openedWorkFrom(body)).toBeNull();
  });

  it("reads the answer of a server that sends schemaVersion and revisionZeroHash (SRV-7F)", () => {
    const work = openedWorkFrom(openBody({ schemaVersion: 1, revisionZeroHash: "b".repeat(64) }));
    expect(work?.documentId).toBe(DOC);
    expect(work?.revisionZeroHash).toBe("b".repeat(64));
    expect(openedWorkFrom(openBody({ schemaVersion: 3 }))).not.toBeNull();
    expect(openedWorkFrom(openBody({ schemaVersion: 3 }))).not.toHaveProperty("revisionZeroHash");
  });

  // KR-V4-WEB (API 1.195.0): the schema of the work is `workSchemaVersion ?? schemaVersion`.
  it("allows underline only on an editable v4 work that advertised support on this open", async () => {
    const v4 = { workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, submitted: false };
    const read = (body: Record<string, unknown>, version: string | null) => openWork(ASSIGNMENT,
      scripted(Response.json(openBody(body), { headers: version === null ? {} : { "ductura-underline": version } })).fetchImpl);
    expect(await read(v4, "v4")).toMatchObject({ status: "opened", underlineAvailable: true });
    for (const outcome of [await read(v4, null), await read(v4, "v3"), await read({}, "v4"),
      await read({ ...v4, submitted: true }, "v4")]) {
      expect(outcome).toMatchObject({ status: "opened" });
      expect(outcome).not.toHaveProperty("underlineAvailable");
    }
  });

  it("reads a confirmed v4 work: workSchemaVersion 4, no schemaVersion, the v4 revision zero hash, a text work", () => {
    for (const kind of [{}, { workKind: "text" }, { documentKind: "text" }]) {
      const work = openedWorkFrom(openBody({ workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, ...kind }));
      expect(work?.schemaVersion).toBe(4);
      expect(work?.revisionZeroHash).toBe(REVISION_ZERO_V4_SHA256);
      expect(work).not.toHaveProperty("documentKind");
    }
  });

  it.each([
    ["4 with another revision zero hash", { workSchemaVersion: 4, revisionZeroHash: "b".repeat(64) }],
    ["4 with the v3 revision zero hash", { workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V3_SHA256 }],
    ["4 without a revision zero hash", { workSchemaVersion: 4 }],
    ["4 beside a schemaVersion", { workSchemaVersion: 4, schemaVersion: 3, revisionZeroHash: REVISION_ZERO_V4_SHA256 }],
    ["4 for a slides work", { workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, workKind: "slides" }],
    ["4 for a spreadsheet work", { workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, workKind: "spreadsheet", sheetSchemaVersion: 1 }],
    ["the v4 hash without workSchemaVersion", { revisionZeroHash: REVISION_ZERO_V4_SHA256 }],
    ["workSchemaVersion other than schemaVersion", { workSchemaVersion: 2, schemaVersion: 3 }],
    ["workSchemaVersion 3 without schemaVersion", { workSchemaVersion: 3 }],
    ["workSchemaVersion 5", { workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V4_SHA256 }],
    ["workSchemaVersion as a string", { workSchemaVersion: "4", revisionZeroHash: REVISION_ZERO_V4_SHA256 }],
  ])("an unconfirmed 4 or a contradiction is refused or stays below v4: %s", (_name, over) => {
    expect(openedWorkFrom(openBody(over))?.schemaVersion).not.toBe(4);
  });

  // ED-OGL-POPISI: the gate for v5 is the gate for v4, with the v5 revision zero. The open answer's contract
  // (generated from the server) now states workSchemaVersion 5, so a confirmed v5 work opens; nothing else with 5 does.
  it("reads a confirmed v5 work: workSchemaVersion 5, no schemaVersion, the v5 revision zero hash, a text work", () => {
    for (const kind of [{}, { workKind: "text" }, { documentKind: "text" }]) {
      const work = openedWorkFrom(openBody({ workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256, ...kind }));
      expect(work?.schemaVersion).toBe(5);
      expect(work?.revisionZeroHash).toBe(REVISION_ZERO_V5_SHA256);
      expect(work).not.toHaveProperty("documentKind");
    }
  });

  it("refuses every other answer with 5, and the v5 hash beside any other version", () => {
    for (const over of [
      { workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V4_SHA256 },
      { workSchemaVersion: 5, revisionZeroHash: "b".repeat(64) },
      { workSchemaVersion: 5 },
      { workSchemaVersion: 5, schemaVersion: 3, revisionZeroHash: REVISION_ZERO_V5_SHA256 },
      { workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256, workKind: "slides" },
      { workSchemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256, workKind: "spreadsheet", sheetSchemaVersion: 1 },
      { workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V5_SHA256 },
    ]) expect(openedWorkFrom(openBody(over))).toBeNull();
    for (const over of [
      { workSchemaVersion: "5", revisionZeroHash: REVISION_ZERO_V5_SHA256 },
      { revisionZeroHash: REVISION_ZERO_V5_SHA256 },
      { schemaVersion: 5, revisionZeroHash: REVISION_ZERO_V5_SHA256 },
    ]) expect(openedWorkFrom(openBody(over))?.schemaVersion).not.toBe(5);
  });

  it("refuses an answer whose 4 is not confirmed, or whose two versions disagree", () => {
    expect(openedWorkFrom(openBody({ workSchemaVersion: 4, revisionZeroHash: "b".repeat(64) }))).toBeNull();
    expect(openedWorkFrom(openBody({ workSchemaVersion: 4 }))).toBeNull();
    expect(openedWorkFrom(openBody({ workSchemaVersion: 4, schemaVersion: 3, revisionZeroHash: REVISION_ZERO_V4_SHA256 }))).toBeNull();
    expect(openedWorkFrom(openBody({ workSchemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, workKind: "slides" }))).toBeNull();
    expect(openedWorkFrom(openBody({ workSchemaVersion: 2, schemaVersion: 3 }))).toBeNull();
    expect(openedWorkFrom(openBody({ workSchemaVersion: 3 }))).toBeNull();
  });

  it("reads a v1 to v3 work as before, with or without the same workSchemaVersion", () => {
    for (const version of [1, 2, 3] as const) {
      const hash = "b".repeat(64);
      expect(openedWorkFrom(openBody({ schemaVersion: version, revisionZeroHash: hash }))).toMatchObject({ schemaVersion: version, revisionZeroHash: hash });
      expect(openedWorkFrom(openBody({ schemaVersion: version, workSchemaVersion: version, revisionZeroHash: hash })))
        .toEqual(openedWorkFrom(openBody({ schemaVersion: version, revisionZeroHash: hash })));
    }
    // The v4 hash on a v3 work is the v3 session's to refuse (verifiedAs), as any other wrong hash.
    expect(openedWorkFrom(openBody({ schemaVersion: 3, workSchemaVersion: 3, revisionZeroHash: REVISION_ZERO_V4_SHA256 }))?.schemaVersion).toBe(3);
    expect(openedWorkFrom(openBody())).not.toHaveProperty("schemaVersion");
  });

  // F4-V13-R04: the kind is `workKind ?? documentKind ?? "text"` (SRV-V14-KIND-ENUM); the server sends workKind alone for slides.
  it.each([
    ["slides by workKind alone", { workKind: "slides", slidesSchemaVersion: 1 }, "slides"],
    ["slides by both fields", { workKind: "slides", documentKind: "slides" }, "slides"],
    ["slides by documentKind alone (an older server)", { documentKind: "slides" }, "slides"],
    ["text by workKind", { workKind: "text" }, undefined],
    ["text by documentKind alone", { documentKind: "text" }, undefined],
    ["text when neither is sent", {}, undefined],
    ["workKind first: text over a documentKind of slides", { workKind: "text", documentKind: "slides" }, undefined],
    ["spreadsheet stays as the contract says", { workKind: "spreadsheet", documentKind: "text", sheetSchemaVersion: 1 }, undefined],
  ] as const)("reads the kind of the work: %s", (_name, over, kind) => {
    const work = openedWorkFrom(openBody(over));
    expect(work).not.toBeNull();
    expect(work?.documentKind).toBe(kind);
    if (kind === undefined) expect(work).not.toHaveProperty("documentKind");
  });

  it.each([true, false])("reads submitted as the server says it (%s)", (submitted) => {
    expect(openedWorkFrom(openBody({ submitted }))?.submitted).toBe(submitted);
  });

  it("an answer of a server without submitted is unavailable at open (DAN-289 O2)", async () => {
    const old = Object.fromEntries(Object.entries(openBody()).filter(([key]) => key !== "submitted"));
    expect(await openWork(ASSIGNMENT, scripted(json(200, old)).fetchImpl))
      .toEqual({ status: "unavailable" });
  });

  it("a profile of 60 characters outside the BMP (120 units) is read (#733)", () => {
    expect(openedWorkFrom(openBody({ evidenceProfileId: "\u{1F4D6}".repeat(60) }))?.evidenceProfileId)
      .toBe("\u{1F4D6}".repeat(60));
  });

  it("an answer with a refused profile is unavailable at open (#733)", async () => {
    const { fetchImpl } = scripted(json(200, openBody({ evidenceProfileId: "   " })));
    expect(await openWork(ASSIGNMENT, fetchImpl)).toEqual({ status: "unavailable" });
  });

  it.each([
    [401, { status: "unauthenticated" }, "unauthenticated"],
    [404, { status: "not_found" }, "not_found"],
    [409, { status: "not_accepting" }, "not_accepting"],
    [409, { status: "not_started" }, "unavailable"],
    [426, { status: "upgrade_required" }, "upgrade_required"],
    [503, { status: "unavailable", stage: "context" }, "unavailable"],
    [200, { status: "opened" }, "unavailable"],
  ])("HTTP %i → %s", async (http, body, status) => {
    expect(await openWork(ASSIGNMENT, scripted(json(http, body)).fetchImpl)).toEqual({ status });
  });

  it("no network is unavailable and says so (ED-01b: the page offers to try again)", async () => {
    expect(await openWork(ASSIGNMENT, scripted(new TypeError("offline")).fetchImpl)).toEqual({ status: "unavailable", offline: true });
  });
});

describe("F-8 3c: the receipt verifier (plan #178 attack 1)", () => {
  const work = { evidenceDomainId: DOMAIN, receiptKeys: [trusted.key] };
  const verify = createReceiptVerifier(work, (txid) => (txid === BASE.clientTransactionId ? SEGMENT_HASH : null));
  const expected = { documentId: DOC, clientTransactionId: BASE.clientTransactionId, revision: BASE.revision };

  it("accepts a receipt of a key from the open route for the sent segment", async () => {
    expect(await verify(trusted.sign({}), expected)).toBe(true);
  });

  it.each([
    ["another document", { documentId: "dokument-drugi" }],
    ["another transaction", { clientTransactionId: "tx-drugi" }],
    ["another revision", { revision: BASE.revision + 1 }],
    ["another segment", { segmentHash: "c".repeat(64) }],
    ["another domain", { evidenceDomainId: "domena-druga" }],
  ])("refuses a validly signed receipt for %s", async (_name, over) => {
    expect(await verify(trusted.sign(over as Partial<EvidenceReceiptPayloadV2>), expected)).toBe(false);
  });

  it("refuses a key the receipt brings, a revoked key and an unknown transaction", async () => {
    const stranger = receiptKey("kljuc-izmisljeni-2");
    expect(await verify(stranger.sign({}), expected)).toBe(false);
    const revoked = receiptKey("kljuc-izmisljeni-3", { revokedAt: "2026-02-01T00:00:00.000Z" });
    const withRevoked = createReceiptVerifier({ evidenceDomainId: DOMAIN, receiptKeys: [revoked.key] }, () => SEGMENT_HASH);
    expect(await withRevoked(revoked.sign({}), expected)).toBe(false);
    const forgetful = createReceiptVerifier(work, () => null);
    expect(await forgetful(trusted.sign({}), expected)).toBe(false);
    const throwing = createReceiptVerifier(work, () => {
      throw new Error("x");
    });
    expect(await throwing(trusted.sign({}), expected)).toBe(false);
  });
});

describe("WEB-38: both routes through createApi and the contract", () => {
  it("an assignment id the contract refuses is unavailable and never sent", async () => {
    const { calls, fetchImpl } = scripted();
    expect(await openWork("zadatak-izmisljeni", fetchImpl)).toEqual({ status: "unavailable" });
    expect(calls).toEqual([]);
  });

  it("a commit the contract refuses is never sent, holds the row and settles no protocol", async () => {
    const protocol = createCommitProtocol();
    const { calls, fetchImpl } = scripted();
    expect(await commitEvidence({ ...INPUT, baseRevision: 2 ** 53 }, fetchImpl, protocol)).toEqual({ status: "invalid" });
    expect(calls).toEqual([]);
    expect(protocol).toMatchObject({ version: "2", agreed: false, probe: null });
  });

  it("a signed answer with a field the contract does not name is never read, so never SYNCED", async () => {
    const signed = { status: "committed", revision: BASE.revision, receipt: { status: "signed", signedReceipt: trusted.sign({}) } };
    const { fetchImpl } = scripted(json(200, { ...signed, extra: true }));
    expect(await commitEvidence(INPUT, fetchImpl)).toEqual({ status: "invalid" });
  });

  it("a refusal whose body the contract does not declare is not that refusal", async () => {
    const { fetchImpl } = scripted(json(409, { status: "txid_reused", extra: 1 }), json(426, { status: "upgrade_required", extra: 1 }));
    expect(await commitEvidence(INPUT, fetchImpl)).toEqual({ status: "invalid" });
    expect(await openWork(ASSIGNMENT, fetchImpl)).toEqual({ status: "upgrade_required" });
  });

  it("an answer declared JSON that is not JSON holds the row and settles nothing", async () => {
    const protocol = createCommitProtocol();
    const { calls, fetchImpl } = scripted(unreadableJson(200), pending("committed", BASE.revision));
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toEqual({ status: "invalid" });
    expect(protocol).toMatchObject({ version: "2", agreed: false });
    expect(await commitEvidence(INPUT, fetchImpl, protocol)).toMatchObject({ receipt: { status: "pending_signature" } });
    expect(protocol.agreed).toBe(true);
    expect(protocolsOf(calls)).toEqual(["2", "2"]);
  });

  it("an unreadable success still confirms nothing, and an unreadable 4xx is not retried by itself", async () => {
    for (const status of [200, 202, 409, 422]) {
      const outcome = await commitEvidence(INPUT, scripted(unreadableJson(status)).fetchImpl);
      expect(outcome).toEqual({ status: "invalid" });
      expect(isRetryable(outcome)).toBe(false);
      expect(ackedRevision(outcome)).toBeNull();
    }
    expect(await openWork(ASSIGNMENT, scripted(unreadableJson(503)).fetchImpl)).toEqual({ status: "unavailable" });
  });

  it("without a transport of its own goes out through the browser's, under the same rules", async () => {
    const browser = vi.fn<typeof globalThis.fetch>(async () => json(426, { status: "upgrade_required" }));
    vi.stubGlobal("fetch", browser);
    try {
      expect(await openWork(ASSIGNMENT)).toEqual({ status: "upgrade_required" });
      expect(String(browser.mock.calls[0]?.[0])).toBe(`${ORIGIN}/api/v1/evidence/open`);
      expect(new Headers(browser.mock.calls[0]?.[1]?.headers).get("ductus-protocol")).toBe("1");
    } finally {
      vi.unstubAllGlobals();
      vi.stubGlobal("location", { origin: ORIGIN });
    }
  });
});

describe("WEB-ER: unreadable commit responses through the drain runner", () => {
  const { open: openJournal, cleanup } = journalKit("e");
  afterEach(cleanup);

  async function queued(...responses: Response[]) {
    const journal = openJournal();
    const createdAt = "2026-10-09T12:00:00.000Z";
    await journal.saveLocal(DOC, {
      kind: "REPLACE_DOCUMENT", clientTransactionId: INPUT.clientTransactionId, baseRevision: BASE.revision - 1,
      document: emptyDocument(() => "aaaaaaaa-0000-4000-8000-000000000001"), createdAt,
    }, createdAt, 0);
    const { calls, fetchImpl } = scripted(...responses);
    const protocol = createCommitProtocol();
    let clock = 0;
    const runner = createDrainRunner({
      journal,
      transport: (documentId, row) =>
        commitEvidence({ ...INPUT, documentId, clientTransactionId: row.clientTransactionId, baseRevision: row.baseRevision }, fetchImpl, protocol),
      verify: createReceiptVerifier({ evidenceDomainId: DOMAIN, receiptKeys: [trusted.key] }, () => SEGMENT_HASH),
      now: () => (clock += 60_000),
      jitter: () => 0.5,
    });
    return { journal, runner, calls, protocol };
  }

  it("holds the row after each unreadable 5xx and retries the same key until a receipt verifies", async () => {
    const { journal, runner, calls, protocol } = await queued(
      unreadableJson(500), unreadableJson(503), committed("duplicate", BASE.revision, trusted.sign({})),
    );
    for (let attempt = 0; attempt < 2; attempt += 1) {
      expect(await runner.step(DOC)).toEqual({ kind: "sent", state: "ERROR", ackedRevision: null });
      expect((await journal.read(DOC)).pending).toMatchObject([{ tx: { clientTransactionId: INPUT.clientTransactionId } }]);
      expect(protocol).toMatchObject({ version: "2", agreed: false, probe: null });
    }
    expect(await runner.step(DOC)).toEqual({ kind: "sent", state: "SYNCED", ackedRevision: BASE.revision });
    expect((await journal.read(DOC)).pending).toEqual([]);
    expect(protocolsOf(calls)).toEqual(["2", "2", "2"]);
    const bodies = calls.map(({ init }) => init.body as string);
    expect(JSON.parse(bodies[0]!).clientTransactionId).toBe(INPUT.clientTransactionId);
    expect(bodies).toEqual([bodies[0], bodies[0], bodies[0]]);
  });

  it("holds the row after unreadable HTTP 200 without acknowledging or replaying it automatically", async () => {
    const { journal, runner, calls } = await queued(unreadableJson(200));
    expect(await runner.step(DOC)).toEqual({ kind: "sent", state: "ERROR", ackedRevision: null });
    expect((await journal.read(DOC)).pending).toMatchObject([{ tx: { clientTransactionId: INPUT.clientTransactionId } }]);
    expect(await runner.step(DOC)).toEqual({ kind: "needs_retry", state: "ERROR" });
    expect(calls).toHaveLength(1);
  });
});

describe("PASTE-IZVOR: a segment that names the source of a paste goes to the paste commit", () => {
  const segmentOf = (event: Record<string, unknown>) =>
    new TextEncoder().encode(JSON.stringify({ evidenceSchema: "ductus-evidence-segment-v4", events: [event] }));
  const external = { ...INPUT, segment: segmentOf({ source: "paste", pasteExternal: "web" }) };
  const state = { currentRevision: 4, documentHash: "b".repeat(64), headSegmentHash: null, lastSequenceTo: 3 };

  it("chooses the route by what the events name", () => {
    expect(commitRouteFor(external.segment)).toBe("evidence.commit-paste.post");
    expect(commitRouteFor(segmentOf({ source: "paste", pasteOrigin: { kind: "ductura-document" } }))).toBe("evidence.commit-paste.post");
    expect(commitRouteFor(segmentOf({ source: "ai-transfer" }))).toBe("evidence.commit-four.post");
    expect(commitRouteFor(segmentOf({ source: "paste", pasteOrigin: { kind: "ai-response" } }))).toBe("evidence.commit-four.post");
  });

  it("sends the protocol header and reads the receipt as the commit does", async () => {
    const { calls, fetchImpl } = scripted(committed("committed", BASE.revision, trusted.sign({})));
    expect(await commitEvidence(external, fetchImpl)).toMatchObject({ status: "committed", revision: BASE.revision });
    const [{ url, init }] = calls as [{ url: string; init: RequestInit }];
    expect(url).toBe(`${ORIGIN}/api/v1/evidence/commit/paste`);
    expect(init.headers).toEqual({ "content-type": "application/json", "ductus-protocol": "2" });
  });

  it("reads a conflict from the declared error body, and nothing from one with an unknown field", async () => {
    const conflict = scripted(json(409, { status: "stale_base", ...state }));
    expect(await commitEvidence(external, conflict.fetchImpl)).toEqual({ status: "stale_base", currentRevision: 4 });
    const extra = scripted(json(409, { status: "stale_base", ...state, izmisljeno: true }));
    expect(await commitEvidence(external, extra.fetchImpl)).toEqual({ status: "invalid" });
  });

  it("goes once more under 1 to the same route after a 426", async () => {
    const { calls, fetchImpl } = scripted(json(426, { status: "upgrade_required" }), committed("committed", BASE.revision, trusted.sign({})));
    expect(await commitEvidence(external, fetchImpl)).toMatchObject({ status: "committed" });
    expect(calls.map((c) => c.url)).toEqual(Array(2).fill(`${ORIGIN}/api/v1/evidence/commit/paste`));
    expect(protocolsOf(calls)).toEqual(["2", "1"]);
  });
});

describe("R-48: an isolated M8 import has its own commit route", () => {
  const event = {
    sequence: 1, source: "import", importId: "555b9951-f7dd-4ef3-9b94-48a8bc9cc906",
    importManifestSha256: "a".repeat(64), beforeDocumentHash: "b".repeat(64), afterDocumentHash: "c".repeat(64),
  };
  const id = "9df64c8a-46a4-4207-ade9-ecd78facefc4";
  const attrs = { nodeId: null, variantGroup: null };
  const paragraph = { type: "paragraph", attrs, content: [{ type: "text", text: "Žaba." }] };
  const insert = { stepType: "replace", from: 0, to: 0, slice: { content: [paragraph] } };
  const remove = { stepType: "replace", from: 7, to: 9, removedSha256: "4816c30b2bd2632cb50bc18cb0661dcb951358533a0be388d250479efab2d990" };
  const assign = { stepType: "attr", attr: "nodeId", pos: 0, value: id };
  const imported = { ...event, steps: [insert, remove, assign] };
  const bytes = (events: unknown[], version = 4) => new TextEncoder().encode(canonicalizeJcs({
    evidenceSchema: "ductus-evidence-segment-v4", canonicalization: "RFC8785-JCS", hashAlgorithm: "sha256",
    documentId: DOC, segmentId: "segment-1", sessionId: "session-1", evidenceProfileId: "profile-1",
    sequenceFrom: 1, sequenceTo: events.length, predecessorSegmentHash: null,
    observedStartedAt: "2026-10-26T09:00:00.000Z", observedEndedAt: "2026-10-26T09:00:00.000Z",
    initialDocumentHash: event.beforeDocumentHash, finalDocumentHash: event.afterDocumentHash, events,
    captureContext: { editorModel: "prosemirror", transactionFormat: `ductus-edit-steps-v${version}` },
  }));
  const input = { ...INPUT, segment: bytes([imported]) };
  const url = `${ORIGIN}/api/v1/evidence/commit/import`;

  it("recognizes both revision zero and an append to a v5 paragraph", () => {
    expect(commitRouteFor(input.segment)).toBe("evidence.commit-import.post");
    const attrs5 = { ...attrs, align: null, indent: null };
    const append = { stepType: "replace", from: 3, to: 3, slice: { openStart: 1, openEnd: 1, content: [
      { type: "paragraph", attrs: { ...attrs5, nodeId: "00000000-0000-4000-8000-000000000000" } },
      { ...paragraph, attrs: attrs5 },
    ] } };
    expect(commitRouteFor(bytes([{ ...event, steps: [append, { ...assign, pos: 4 }] }], 5))).toBe("evidence.commit-import.post");
  });

  it.each([4, 5])("routes only canonical DOCX blocks after restoring a v%i append", version => {
    const wrapper = { type: "paragraph", attrs: { nodeId: "00000000-0000-4000-8000-000000000000",
      variantGroup: null, ...(version === 5 && { align: null, indent: null }) } };
    const heading = { type: "heading", attrs: { nodeId: null, level: 2 }, content: [{ type: "text", text: "📚", marks: [{ type: "bold" }] }] };
    const quote = { type: "quote", attrs: { nodeId: null }, content: paragraph.content };
    const bullet = { ...quote, type: "bulletItem", attrs: { nodeId: null, ...(version === 5 && { level: null }) } };
    const route = (first: unknown, second: unknown, third: unknown, start: unknown = wrapper) => {
      const slice = { openStart: 1, openEnd: 1, content: [start, first, second, third] };
      return commitRouteFor(bytes([{ ...event, steps: [
        { ...insert, from: 3, to: 3, slice }, { ...assign, pos: 4 },
        { ...assign, pos: 8, value: "11111111-1111-4111-8111-111111111111" },
        { ...assign, pos: 15, value: "22222222-2222-4222-8222-222222222222" },
      ] }], version));
    };
    for (const level of [1, 2, 3]) {
      expect(route({ ...heading, attrs: { nodeId: null, level } }, quote, bullet)).toBe("evidence.commit-import.post");
    }
    for (const level of [0, 4, null, "2"]) {
      expect(route({ ...heading, attrs: { nodeId: null, level } }, quote, bullet)).toBe("evidence.commit-four.post");
    }
    expect(route(heading, { ...quote, attrs }, bullet)).toBe("evidence.commit-four.post");
    expect(route(heading, quote, { ...bullet, attrs: { nodeId: null, ...(version === 4 && { level: null }) } })).toBe("evidence.commit-four.post");
    expect(route(heading, quote, { ...bullet, type: "orderedItem" })).toBe("evidence.commit-four.post");
    expect(route(heading, quote, bullet, { type: "quote", attrs: { nodeId: id } })).toBe("evidence.commit-four.post");
  });

  it("routes persisted bold and italic runs without relying on the live preview", () => {
    const run = (text: string, ...marks: string[]) => ({ type: "text", text, marks: marks.map(type => ({ type })) });
    const route = (content: unknown[]) => commitRouteFor(bytes([{ ...event, steps: [
      { ...insert, slice: { content: [{ ...paragraph, content }] } }, remove, assign,
    ] }]));
    expect(route([run("Ž", "bold"), run("a", "italic"), run("b", "bold", "italic"), { type: "text", text: "a." }]))
      .toBe("evidence.commit-import.post");
    for (const runs of [[run("Žaba.", "italic", "bold")], [run("Žaba.", "imported")], [run("Žaba.")],
      [run("Ž", "bold"), run("aba.", "bold")], [run("", "italic")], [run(" ", "italic")]]) {
      expect(route(runs)).toBe("evidence.commit-four.post");
    }
  });

  it("keeps Studio stamps, mixed formatting, unbound claims and non-isolated imports off the M8 route", () => {
    const marked = { ...paragraph, content: [{ type: "text", text: "Iz Studija · 2026-10-26T09:00:00.000Z · blk_" + "a".repeat(32), marks: [{ type: "imported" }] }] };
    for (const content of [[marked], [paragraph, marked], [{ ...paragraph, type: "quote" }], []]) {
      const steps = [{ ...insert, slice: { content } }, remove, assign];
      if (content.length > 1) steps.push({ ...assign, pos: 7, value: event.importId });
      expect(commitRouteFor(bytes([{ ...event, steps }]))).toBe("evidence.commit-four.post");
    }
    const next = { ...imported, sequence: 2, beforeDocumentHash: event.afterDocumentHash };
    expect(commitRouteFor(bytes([imported, next]))).toBe("evidence.commit-four.post");
    expect(commitRouteFor(bytes([{ ...imported, importId: "" }]))).toBe("evidence.commit-four.post");
    expect(commitRouteFor(bytes([{ ...imported, steps: [insert, assign] }]))).toBe("evidence.commit-four.post");
  });

  it("sends the original bytes with protocol 2 and keeps pending signatures pending", async () => {
    const { calls, fetchImpl } = scripted(pending("committed", BASE.revision));
    expect(await commitEvidence(input, fetchImpl)).toMatchObject({ receipt: { status: "pending_signature" } });
    expect(calls.map(c => c.url)).toEqual([url]);
    expect(protocolsOf(calls)).toEqual(["2"]);
    expect(decodeBase64(JSON.parse(calls[0]!.init.body as string).segments[0])).toEqual(input.segment);
  });

  it("retries 426 once under protocol 1 with the same route, key and body", async () => {
    const { calls, fetchImpl } = scripted(json(426, { status: "upgrade_required" }), committed("committed", BASE.revision, trusted.sign({})));
    expect(await commitEvidence(input, fetchImpl)).toMatchObject({ status: "committed", revision: BASE.revision });
    expect(calls.map(c => c.url)).toEqual([url, url]);
    expect(protocolsOf(calls)).toEqual(["2", "1"]);
    expect(calls[1]!.init.body).toEqual(calls[0]!.init.body);
  });

  it("reads only declared conflicts and never retries a refused import as a generic commit", async () => {
    const conflict = { status: "stale_base", currentRevision: 4, documentHash: "b".repeat(64), headSegmentHash: null, lastSequenceTo: 3 };
    expect(await commitEvidence(input, scripted(json(409, conflict)).fetchImpl)).toEqual({ status: "stale_base", currentRevision: 4 });
    expect(await commitEvidence(input, scripted(json(409, { ...conflict, extra: true })).fetchImpl)).toEqual({ status: "invalid" });
    const refused = scripted(json(422, { status: "invalid" }));
    expect(await commitEvidence(input, refused.fetchImpl)).toEqual({ status: "invalid_document" });
    expect(refused.calls.map(c => c.url)).toEqual([url]);
  });
});
