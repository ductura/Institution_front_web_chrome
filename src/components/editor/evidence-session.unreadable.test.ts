// @vitest-environment node
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";

import type { OpenedWork } from "@/client/evidence-ingest";
import { REVISION_ZERO_V5_SHA256 } from "@/domain/document/revision-zero";
import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { DOC, DOMAIN, PROFILE, sha256, trusted, UTC } from "@/lib/sync/evidence-test-kit";

import { EvidenceSession } from "./evidence-session";

/** A work a newer page wrote with a field this page does not know: the load says so, not that the device cannot save. */

const journals: AtomicDexieJournal[] = [];
afterEach(() => { journals.splice(0).forEach((journal) => journal.close()); });

const paragraph = (extra: Record<string, unknown>) => ({
  type: "paragraph", id: "aaaaaaaa-0000-4000-8000-000000000001",
  children: [{ type: "text", text: "Ogledna rečenica.", marks: [] }], ...extra,
});

async function loaded(extra: Record<string, unknown>, change: Partial<OpenedWork> = {}) {
  const document = new TextEncoder().encode(canonicalizeJcs({ schemaVersion: 5, sources: [], nodes: [paragraph(extra)] } as unknown as JcsJsonValue));
  const work: OpenedWork = {
    documentId: DOC, evidenceProfileId: PROFILE, evidenceDomainId: DOMAIN, receiptKeys: [trusted.key],
    currentRevision: 1, lastSequenceTo: 1, headSegmentHash: "b".repeat(64), submitted: false, schemaVersion: 5,
    revisionZeroHash: REVISION_ZERO_V5_SHA256, document, documentHash: sha256(document), ...change,
  };
  const journal = new AtomicDexieJournal("e".repeat(64), { indexedDB: new IDBFactory(), IDBKeyRange });
  journals.push(journal);
  const session = new EvidenceSession({
    journal, documentId: DOC, schemaVersion: 5, now: () => new Date(UTC),
    network: { online: () => true, onOnline: () => () => {} },
    storedProfile: (meta: { evidenceProfileId?: string } | null) => meta?.evidenceProfileId ?? null,
    open: async () => ({ status: "opened", work }),
    replayer: () => { throw new Error("no replay before the work opens"); },
    drain: () => { throw new Error("no send before the work opens"); },
  } as unknown as ConstructorParameters<typeof EvidenceSession>[0]);
  const result = await session.load();
  return { result, snapshot: session.snapshot() };
}

describe("a work this page cannot read", () => {
  it("halts the load as written by a newer page when the server's document has a field unknown here", async () => {
    const { result, snapshot } = await loaded({ kasnijePolje: true });
    expect(result).toEqual({ kind: "unavailable" });
    expect(snapshot).toMatchObject({ failure: "unavailable", unreadable: true });
  });

  it.each([
    ["the bytes do not give the hash", { documentHash: "c".repeat(64) }],
    ["the answer is for another work", { documentId: "aaaaaaaa-0000-4000-8000-000000000009" }],
    ["the answer is of another version", { schemaVersion: 4 as const }],
  ])("does not put it down to an old page when %s", async (_, change) => {
    const { result, snapshot } = await loaded({ kasnijePolje: true }, change);
    expect(result).toEqual({ kind: "unavailable" });
    expect(snapshot.unreadable).toBeUndefined();
  });

  it("does not put a known document with a wrong revision zero down to an old page", async () => {
    const { snapshot } = await loaded({}, { revisionZeroHash: "d".repeat(64) });
    expect(snapshot.failure).toBe("unavailable");
    expect(snapshot.unreadable).toBeUndefined();
  });
});
