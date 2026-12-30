// @vitest-environment node
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import type { BuiltSegment } from "../editor";
import type { EvidenceOpening } from "../sync/journal-types";
import {
  answer, capture, committed, conflict, deps, DOC, journalKit, openedAfter, R0, raw, runnerFor, save, server, UTC, type Chain,
} from "../sync/runner/evidence-test-kit";
import { protectJournal } from "./sealed-rows";
import { forgetJournalKey, journalEpoch, receiveJournalKey } from "./session-key";
import { AtomicDexieJournal } from "./atomic-dexie-journal";

/**
 * OPORAVAK-SLANJA: the text an author kept over the server's version, when the work was submitted and the server did not
 * receive it. Every key, id and text is invented.
 */
const DECIDED = "2026-10-24T13:00:00.000Z";
const { open, nextScope, cleanup } = journalKit("7");
afterEach(cleanup);

let SEG: BuiltSegment[];
let OTHER: BuiltSegment[];
let NEXT: BuiltSegment[];
let SERVER: EvidenceOpening;
let kept: unknown;
let local: Chain;
beforeAll(async () => {
  local = await capture(3);
  SEG = local.segments;
  OTHER = (await capture(2, 1, null, "Uvod s drugog uredaja")).segments;
  NEXT = (await capture(2, 3, OTHER[1]!.sha256, "Uvod s drugog uredaja")).segments;
  SERVER = openedAfter(OTHER[1]!, R0 + 2);
}, 60_000);

const textOf = async (journal: AtomicDexieJournal) => (await journal.readEvidence(DOC)).snapshot!.document;
const unreceived = async (journal: AtomicDexieJournal, submitted = true) =>
  (await journal.readSalvage(DOC, undefined, submitted)).map((copy) => copy.unreceived ?? null);

/** The author chose the text of this device over the server's version; nothing was written after that. */
async function keptText(scope = nextScope(), journal = open(scope)): Promise<AtomicDexieJournal> {
  await journal.startEvidence(DOC, local.opened, UTC);
  for (const built of SEG.slice(0, 2)) await save(journal, built);
  await runnerFor(journal, server(R0, () => conflict("chain_conflict", R0 + 2))).step(DOC);
  const text = await textOf(journal);
  kept = text;
  await journal.adoptServerEvidence(DOC, SERVER, true, DECIDED, 2, undefined, { document: text, over: R0 });
  return journal;
}
const discarded = async (journal: AtomicDexieJournal) => {
  await journal.discardAfterSubmission(DOC);
  const [copy, ...rest] = await journal.readSalvage(DOC);
  expect(rest).toEqual([]);
  expect(copy).toMatchObject({ kept: true });
  expect(copy).not.toHaveProperty("keep");
  return copy!.unreceived ?? null;
};

describe("OPORAVAK-SLANJA: a kept text the server did not receive", () => {
  it("is told for a submitted work only, and stays with the copy after the rest is deleted", async () => {
    const journal = await keptText();
    expect(await unreceived(journal, false)).toEqual([null]);
    expect(await unreceived(journal)).toEqual([kept]);
    // The version submitted elsewhere is taken as the work's text; the choice stays as it was.
    await journal.startEvidence(DOC, { ...SERVER, currentRevision: R0 + 5 }, UTC);
    expect(await unreceived(journal)).toEqual([kept]);
    expect(await discarded(journal)).toEqual(kept);
    // The work goes on: its new record neither removes nor repeats the text.
    await journal.startEvidence(DOC, SERVER, UTC);
    expect(await unreceived(journal, false)).toEqual([kept]);
    await journal.discardAfterSubmission(DOC);
    expect(await unreceived(journal)).toEqual([kept]);
  });

  it("is the author's last text while the device holds it, and only the chosen text once the rest is deleted", async () => {
    const journal = await keptText();
    for (const [at, built] of NEXT.entries()) await journal.saveSegment(DOC, built, UTC, 3 + at);
    const last = await textOf(journal);
    expect(last).not.toEqual(kept);
    expect(await unreceived(journal)).toEqual([last]);
    // Deleted by the author, the later words are nowhere on the device; the text of the choice stays.
    const words = JSON.stringify((last as { nodes: { children: unknown }[] }).nodes.map(({ children }) => children));
    const device = async () => JSON.stringify(await Promise.all(raw(journal).tables.map((table) => table.toArray())));
    expect(await device()).toContain(words.slice(1, -1));
    expect(await discarded(journal)).toEqual(kept);
    expect(await device()).not.toContain(words.slice(1, -1));
    expect(await unreceived(journal)).toEqual([kept]);
  });

  it("is not told once the server confirmed it, also with newer rows still to send", async () => {
    const journal = await keptText();
    for (const [at, built] of NEXT.entries()) await journal.saveSegment(DOC, built, UTC, 3 + at);
    await answer(journal, committed(R0 + 3));
    expect((await journal.readEvidence(DOC)).pending).toHaveLength(1);
    expect(await unreceived(journal)).toEqual([null]);
    expect(await discarded(journal)).toBeNull();
  });

  it("is told while a reopened conflict waits, and settled by the author's next decision", async () => {
    const journal = await keptText();
    await journal.reopenConflict(DOC, R0 + 3, DECIDED);
    expect(await unreceived(journal)).toEqual([kept]);
    await journal.adoptServerEvidence(DOC, { ...SERVER, currentRevision: R0 + 3 }, true, DECIDED, 4);
    // The newest copy is a replaced text, which is listed as such.
    expect(await unreceived(journal)).toEqual([null, null]);
  });
});

describe("OPORAVAK-SLANJA: peekCopies", () => {
  const some = (scope: string) => AtomicDexieJournal.peekCopies(scope, DOC, deps);

  it("tells whether a copy would be listed, and creates nothing", async () => {
    const none = nextScope();
    expect(await some(none)).toBe(false);
    expect((await deps.indexedDB.databases()).map(({ name }) => name)).not.toContain(`ductus-journal-v1-${none}`);
    const scope = nextScope();
    const journal = await keptText(scope);
    // A kept text on its way into the work is not a copy to show.
    expect(await some(scope)).toBe(false);
    await journal.discardAfterSubmission(DOC);
    expect(await some(scope)).toBe(true);
    expect(await AtomicDexieJournal.peekCopies(scope, "33333333-3333-4333-8333-333333333333", deps)).toBe(false);
    await raw(journal).table("control").put({ key: "logout" });
    expect(await some(scope)).toBe(false);
  });

  it("refuses an id that is not a document's", async () => {
    await expect(AtomicDexieJournal.peekCopies(nextScope(), "", deps)).rejects.toMatchObject({ code: "invalid_input" });
  });
});

it("atomically adopts the server version with an encrypted queue and a recoverable local copy", async () => {
  const scope = nextScope();
  const journal = open(scope);
  protectJournal(raw(journal), scope);
  await receiveJournalKey(new Response(JSON.stringify({ journalScope: scope, sessionTag: "synthetic" }), {
    headers: { "ductus-journal-key": "ab".repeat(32) },
  }), journalEpoch());
  try {
    await keptText(scope, journal);
    expect(await textOf(journal)).toEqual(JSON.parse(new TextDecoder().decode(SERVER.document)));
    expect(await raw(journal).table("pending").count()).toBe(0);
    expect(await journal.readSalvage(DOC)).toMatchObject([{ document: kept, kept: true }]);
  } finally {
    forgetJournalKey();
  }
});
