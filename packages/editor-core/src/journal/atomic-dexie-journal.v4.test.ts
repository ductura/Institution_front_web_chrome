// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import type { VersionedDocument } from "../document/document";
import {
  REVISION_ZERO_V3_JCS, REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256, revisionZeroDocumentV4,
} from "../document/document/revision-zero";
import { verifyWorkOpening } from "../serverSync/work-opening";
import type { EvidenceOpening, StoredWorkOpening } from "../sync/journal-types";
import { DOC, journalKit, PROFILE, raw, sha256, UTC } from "../sync/runner/evidence-test-kit";

/**
 * KR-V4-WEB part 1 adds the v4 document functions of editor-core but opens no
 * work as v4: the client cannot confirm a v4 work yet. These tests pin that
 * the journal still takes no v4 document on any path a student's work uses
 * today (opening, offline reopening, saving without evidence). When part 2
 * activates v4 they are the ones to change, on purpose. Fake-indexeddb,
 * invented ids and text only.
 */

const kit = journalKit("a");
afterEach(kit.cleanup);

const encoder = new TextEncoder();
const LATER = "2026-10-24T12:30:00.000Z";

function opening(jcs: string, over: Partial<EvidenceOpening> = {}): EvidenceOpening {
  const document = encoder.encode(jcs);
  return {
    documentId: DOC, currentRevision: 0, documentHash: sha256(document), headSegmentHash: null,
    lastSequenceTo: 0, document, evidenceProfileId: PROFILE, ...over,
  };
}

async function startedV3() {
  const opened = opening(REVISION_ZERO_V3_JCS);
  const work = (await verifyWorkOpening(DOC, opened))!;
  const journal = kit.open();
  await journal.startEvidence(DOC, opened, UTC, work);
  return { journal, work };
}

describe("KR-V4-WEB part 1: no v4 work is opened or journalled yet", () => {
  it("the v4 revision zero answer is no verified work opening, with or without the v4 proof", async () => {
    const opened = opening(REVISION_ZERO_V4_JCS);
    expect(opened.documentHash).toBe(REVISION_ZERO_V4_SHA256);
    expect(await verifyWorkOpening(DOC, opened)).toBeNull();
    expect(await verifyWorkOpening(DOC, opened, { documentId: DOC, sha256: REVISION_ZERO_V4_SHA256 })).toBeNull();
  });

  it("startEvidence refuses a v4 snapshot and writes nothing", async () => {
    const journal = kit.open();
    await expect(journal.startEvidence(DOC, opening(REVISION_ZERO_V4_JCS), UTC)).rejects.toMatchObject({ code: "invalid_input" });
    expect(await raw(journal).table("snapshots").count()).toBe(0);
    expect(await raw(journal).table("works").count()).toBe(0);
  });

  it("a stored opening rewritten to claim v4 with the v4 revision zero is unavailable (null)", async () => {
    const { journal } = await startedV3();
    const works = raw(journal).table<StoredWorkOpening, string>("works");
    const row = (await works.get(DOC))!;
    const v4 = encoder.encode(REVISION_ZERO_V4_JCS);
    await works.put({
      ...row, schemaVersion: 4, revisionZeroHash: REVISION_ZERO_V4_SHA256, document: v4, documentHash: sha256(v4),
    } as unknown as StoredWorkOpening);
    const snapshots = raw(journal).table("snapshots");
    await snapshots.put({ ...(await snapshots.get(DOC)), document: revisionZeroDocumentV4() });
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
});
