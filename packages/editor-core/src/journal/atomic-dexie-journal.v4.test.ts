// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import { validateDocumentV4, type VersionedDocument } from "../document/document";
import { EDIT_STEP_FORMAT_V4 } from "../document/document/edit-step";
import { canonicalizeJcs } from "../document/forensics/jcs";
import {
  REVISION_ZERO_NODE_ID, REVISION_ZERO_V3_JCS, REVISION_ZERO_V3_SHA256, REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256,
  REVISION_ZERO_V5_SHA256, revisionZeroDocumentV3, revisionZeroDocumentV4,
} from "../document/document/revision-zero";
import type { CanonicalDocumentV4 } from "../document/document/schema";
import { v4Of, verifyWorkOpening } from "../serverSync/work-opening";
import type { EvidenceOpening, StoredWorkOpening } from "../sync/journal-types";
import { DOC, journalKit, PROFILE, raw, sha256, UTC } from "../sync/runner/evidence-test-kit";

/**
 * KR-V4-WEB part 2: the journal takes a v4 work only once it is CONFIRMED,
 * i.e. verified with the v4 revision zero hash as the server's proof
 * (`workSchemaVersion` 4 of API 1.195.0, adapted by `openedWorkFrom`). A v4
 * answer without that proof, or with any other hash, stays refused as in
 * part 1, and no v1 to v3 path takes a v4 document. Fake-indexeddb, invented
 * ids and text only.
 */

const kit = journalKit("a");
afterEach(kit.cleanup);

const encoder = new TextEncoder();
const LATER = "2026-10-24T12:30:00.000Z";
const V4_PROOF = { documentId: DOC, sha256: REVISION_ZERO_V4_SHA256 } as const;
const OTHER_HASH = "ab".repeat(32);

function opening(jcs: string, over: Partial<EvidenceOpening> = {}): EvidenceOpening {
  const document = encoder.encode(jcs);
  return {
    documentId: DOC, currentRevision: 0, documentHash: sha256(document), headSegmentHash: null,
    lastSequenceTo: 0, document, evidenceProfileId: PROFILE, ...over,
  };
}

/** An invented v4 text, one sentence in the revision zero paragraph. */
function writtenV4(): CanonicalDocumentV4 {
  const doc = revisionZeroDocumentV4();
  return {
    ...doc,
    nodes: [{ type: "paragraph", id: REVISION_ZERO_NODE_ID, children: [{ type: "text", text: "Ogledna rečenica.", marks: [] }] }],
  } as CanonicalDocumentV4;
}

async function startedV3() {
  const opened = opening(REVISION_ZERO_V3_JCS);
  const work = (await verifyWorkOpening(DOC, opened))!;
  const journal = kit.open();
  await journal.startEvidence(DOC, opened, UTC, work);
  return { journal, work };
}

async function startedV4() {
  const opened = opening(REVISION_ZERO_V4_JCS);
  const work = (await verifyWorkOpening(DOC, opened, V4_PROOF))!;
  const journal = kit.open();
  await journal.startEvidence(DOC, opened, UTC, work);
  return { journal, work };
}

describe("KR-V4-WEB part 2: a confirmed v4 work is opened and journalled", () => {
  it("the v4 revision zero answer with the v4 proof is a verified v4 work with the v4 step format", async () => {
    const opened = opening(REVISION_ZERO_V4_JCS);
    expect(opened.documentHash).toBe(REVISION_ZERO_V4_SHA256);
    const work = await verifyWorkOpening(DOC, opened, V4_PROOF);
    expect(work).toMatchObject({
      documentId: DOC, revision: 0, snapshotSha256: REVISION_ZERO_V4_SHA256,
      schemaVersion: 4, transactionFormat: EDIT_STEP_FORMAT_V4,
    });
    expect(work?.documentKind).toBeUndefined();
    expect(v4Of(work!)).toEqual(revisionZeroDocumentV4());
  });

  it("a later revision of a confirmed v4 work is verified with the same proof", async () => {
    const jcs = canonicalizeJcs(writtenV4());
    expect(validateDocumentV4(JSON.parse(jcs)).ok).toBe(true);
    const opened = opening(jcs, { currentRevision: 3, lastSequenceTo: 5, headSegmentHash: OTHER_HASH });
    const work = await verifyWorkOpening(DOC, opened, V4_PROOF);
    expect(work).toMatchObject({ revision: 3, schemaVersion: 4, transactionFormat: EDIT_STEP_FORMAT_V4 });
  });

  it("startEvidence keeps the v4 snapshot and its opening with the v4 revision zero hash", async () => {
    const { journal, work } = await startedV4();
    const snapshot = await raw(journal).table("snapshots").get(DOC);
    expect(snapshot?.document).toEqual(revisionZeroDocumentV4());
    const row = await raw(journal).table<StoredWorkOpening, string>("works").get(DOC);
    expect(row).toMatchObject({ schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, documentHash: REVISION_ZERO_V4_SHA256 });
    const contents = await journal.readEvidence(DOC, work);
    expect(contents.snapshot?.document).toEqual(revisionZeroDocumentV4());
    expect(contents.meta?.evidenceHead).toEqual({ segmentHash: null, lastSequenceTo: 0 });
  });

  it("readVerifiedWork opens the confirmed v4 work again without a network", async () => {
    const { journal } = await startedV4();
    const again = await journal.readVerifiedWork(DOC);
    expect(again).toMatchObject({ schemaVersion: 4, revision: 0, transactionFormat: EDIT_STEP_FORMAT_V4 });
    expect(v4Of(again!)).toEqual(revisionZeroDocumentV4());
  });

  it("saveUncovered takes a v4 document under the v4 work", async () => {
    const { journal, work } = await startedV4();
    const meta = await journal.saveUncovered(DOC, writtenV4() as unknown as VersionedDocument, "gap", LATER, 0, work);
    expect(meta.evidenceStopped).toBe("gap");
    expect((await raw(journal).table("snapshots").get(DOC))?.document).toEqual(writtenV4());
  });
});

describe("a restored version is still owed its label when the work is opened again", () => {
  it.each([[4, REVISION_ZERO_V4_SHA256, {}], [5, REVISION_ZERO_V5_SHA256, { align: "center", indent: 2 }]] as const)("in a v%i work", async (version, zero, layout) => {
    const written = writtenV4();
    const jcs = canonicalizeJcs({ ...written, schemaVersion: version, nodes: [{ ...written.nodes[0]!, ...layout }] } as never);
    const opened = opening(jcs, { currentRevision: 3, lastSequenceTo: 5, headSegmentHash: OTHER_HASH });
    const work = (await verifyWorkOpening(DOC, opened, { documentId: DOC, sha256: zero }))!;
    expect(work.schemaVersion).toBe(version);
    const journal = kit.open();
    await journal.startEvidence(DOC, opened, UTC, work);
    const intent = { documentId: DOC, segmentHash: OTHER_HASH, fromRevision: 1, confirmedRevision: 3 };
    await raw(journal).table("timings").put({ segmentHash: OTHER_HASH, documentId: DOC, sequenceFrom: 5, events: [{ sequence: 5, stepOffsetsMs: [0] }] });
    await raw(journal).table("restoreIntents").put(intent);
    expect(await journal.readRestoreIntents(DOC, work)).toEqual([intent]);
  });
});

describe("KR-V4-WEB part 2: an unconfirmed 4 stays refused", () => {
  it("the v4 answer is no work without a proof, with the v3 hash, another hash or another work's proof", async () => {
    const opened = opening(REVISION_ZERO_V4_JCS);
    expect(await verifyWorkOpening(DOC, opened)).toBeNull();
    expect(await verifyWorkOpening(DOC, opened, { documentId: DOC, sha256: REVISION_ZERO_V3_SHA256 })).toBeNull();
    expect(await verifyWorkOpening(DOC, opened, { documentId: DOC, sha256: OTHER_HASH })).toBeNull();
    expect(await verifyWorkOpening(DOC, opened, { documentId: "drugi-izmisljeni-rad", sha256: REVISION_ZERO_V4_SHA256 })).toBeNull();
    // The answer of another work, or one whose hash does not match its bytes.
    expect(await verifyWorkOpening("drugi-izmisljeni-rad", opened, V4_PROOF)).toBeNull();
    expect(await verifyWorkOpening(DOC, { ...opened, documentHash: OTHER_HASH }, V4_PROOF)).toBeNull();
  });

  it("the v4 proof takes no v1 to v3 document and no revision zero with a history", async () => {
    expect(await verifyWorkOpening(DOC, opening(REVISION_ZERO_V3_JCS), V4_PROOF)).toBeNull();
    expect(await verifyWorkOpening(DOC, opening(REVISION_ZERO_V4_JCS, { lastSequenceTo: 1 }), V4_PROOF)).toBeNull();
    expect(await verifyWorkOpening(DOC, opening(REVISION_ZERO_V4_JCS, { headSegmentHash: OTHER_HASH }), V4_PROOF)).toBeNull();
    const jcs = canonicalizeJcs(writtenV4());
    expect(await verifyWorkOpening(DOC, opening(jcs), V4_PROOF)).toBeNull();
  });

  it("startEvidence without a verified work refuses a v4 snapshot and writes nothing", async () => {
    const journal = kit.open();
    await expect(journal.startEvidence(DOC, opening(REVISION_ZERO_V4_JCS), UTC)).rejects.toMatchObject({ code: "invalid_input" });
    expect(await raw(journal).table("snapshots").count()).toBe(0);
    expect(await raw(journal).table("works").count()).toBe(0);
  });

  it("a stored opening claiming v4 with another revision zero hash is unavailable (null)", async () => {
    const { journal } = await startedV4();
    const works = raw(journal).table<StoredWorkOpening, string>("works");
    const row = (await works.get(DOC))!;
    await works.put({ ...row, revisionZeroHash: REVISION_ZERO_V3_SHA256 });
    expect(await journal.readVerifiedWork(DOC)).toBeNull();
    await works.put({ ...row, schemaVersion: 3 });
    expect(await journal.readVerifiedWork(DOC)).toBeNull();
  });

  it("a stored v3 opening rewritten to claim v4 without the v4 snapshot is unavailable (null)", async () => {
    const { journal } = await startedV3();
    const works = raw(journal).table<StoredWorkOpening, string>("works");
    const row = (await works.get(DOC))!;
    await works.put({ ...row, schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256 });
    expect(await journal.readVerifiedWork(DOC)).toBeNull();
  });

  it("saveUncovered refuses a v4 document under a v3 work and leaves the record as it was", async () => {
    const { journal, work } = await startedV3();
    const before = await raw(journal).table("snapshots").get(DOC);
    await expect(journal.saveUncovered(
      DOC, revisionZeroDocumentV4() as unknown as VersionedDocument, "gap", LATER, 0, work,
    )).rejects.toMatchObject({ code: "invalid_input" });
    expect(await raw(journal).table("snapshots").get(DOC)).toEqual(before);
  });

  it("saveUncovered refuses a v3 document under a v4 work and leaves the record as it was", async () => {
    const { journal, work } = await startedV4();
    const before = await raw(journal).table("snapshots").get(DOC);
    await expect(journal.saveUncovered(
      DOC, revisionZeroDocumentV3(), "gap", LATER, 0, work,
    )).rejects.toMatchObject({ code: "invalid_input" });
    expect(await raw(journal).table("snapshots").get(DOC)).toEqual(before);
  });
});
