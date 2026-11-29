import { describe, expect, it } from "vitest";

import { canonicalizeJcs } from "../forensics/jcs";
import { FIXTURE_V4 } from "./fixture-v4";
import {
  REVISION_ZERO_JCS, REVISION_ZERO_V3_JCS, REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256, revisionZeroDocumentV4,
} from "./revision-zero";
import {
  MAX_DOCUMENT_SNAPSHOT_BYTES, verifyDocumentSnapshot, verifyDocumentSnapshotV4, verifyVersionedDocumentSnapshot,
} from "./snapshot";
import { validateVersionedDocument } from "./validate";

/**
 * KR-V4-WEB part 1: the v4 snapshot check is an entry of its own. The paths
 * a student's work takes today (`verifyDocumentSnapshot`,
 * `verifyVersionedDocumentSnapshot`, `validateVersionedDocument`) still refuse
 * every v4 document. Invented data only.
 */

const bytes = (text: string) => new TextEncoder().encode(text);

describe("verifyDocumentSnapshotV4", () => {
  it("accepts the v4 revision zero with its fixed hash", async () => {
    expect(await verifyDocumentSnapshotV4(bytes(REVISION_ZERO_V4_JCS))).toEqual({
      ok: true, document: revisionZeroDocumentV4(), text: REVISION_ZERO_V4_JCS, sha256: REVISION_ZERO_V4_SHA256,
    });
  });

  it("accepts the exact JCS of the full v4 fixture", async () => {
    const result = await verifyDocumentSnapshotV4(bytes(canonicalizeJcs(FIXTURE_V4)));
    expect(result).toMatchObject({ ok: true, document: FIXTURE_V4 });
  });

  it("refuses v1 and v3 bytes, a non-canonical form and an oversized snapshot", async () => {
    expect(await verifyDocumentSnapshotV4(bytes(REVISION_ZERO_JCS))).toEqual({ ok: false, reason: "invalid" });
    expect(await verifyDocumentSnapshotV4(bytes(REVISION_ZERO_V3_JCS))).toEqual({ ok: false, reason: "invalid" });
    expect(await verifyDocumentSnapshotV4(bytes(REVISION_ZERO_V4_JCS.replace("[]}", "[] }")))).toEqual({ ok: false, reason: "invalid" });
    expect(await verifyDocumentSnapshotV4(new Uint8Array(MAX_DOCUMENT_SNAPSHOT_BYTES + 1))).toEqual({ ok: false, reason: "too_large" });
    expect(await verifyDocumentSnapshotV4("not bytes" as unknown as Uint8Array)).toEqual({ ok: false, reason: "invalid" });
  });
});

describe("the live paths still refuse v4", () => {
  it("validateVersionedDocument refuses schemaVersion 4", () => {
    expect(validateVersionedDocument(revisionZeroDocumentV4())).toMatchObject({
      ok: false, errors: expect.arrayContaining([{ path: "$.schemaVersion", code: "SCHEMA_VERSION_INVALID" }]),
    });
    expect(validateVersionedDocument(FIXTURE_V4).ok).toBe(false);
  });

  it("verifyVersionedDocumentSnapshot and verifyDocumentSnapshot refuse v4 bytes", async () => {
    for (const text of [REVISION_ZERO_V4_JCS, canonicalizeJcs(FIXTURE_V4)]) {
      expect(await verifyVersionedDocumentSnapshot(bytes(text))).toEqual({ ok: false, reason: "invalid" });
      expect(await verifyDocumentSnapshot(bytes(text))).toEqual({ ok: false, reason: "invalid" });
    }
  });
});
