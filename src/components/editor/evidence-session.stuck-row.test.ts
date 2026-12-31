// @vitest-environment node
import { Editor } from "@tiptap/core";
import { closeHistory } from "@tiptap/pm/history";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { afterEach, describe, expect, it } from "vitest";

import { decodeBase64, type OpenedWork } from "@/client/evidence-ingest";
import { drainJournalFor } from "@/client/evidence-session-deps";
import { EDIT_STEP_FORMAT_V4, EDIT_STEP_FORMAT_V5, parseEditSteps } from "@/domain/document/edit-step";
import {
  REVISION_ZERO_V4_JCS, REVISION_ZERO_V4_SHA256, REVISION_ZERO_V5_JCS, REVISION_ZERO_V5_SHA256,
} from "@/domain/document/revision-zero";
import type { EvidenceSegment } from "@/domain/forensics/evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";
import { createBrowserAcademicReplayer } from "@/domain/forensics/replay/edit-steps-versioned-browser-replayer";
import type { QueuedTransaction } from "@/domain/sync/journal-types";
import { canonicalToTiptapV4, canonicalToTiptapV5, createEditorExtensionsV4, createEditorExtensionsV5 } from "@/editor";
import { AtomicDexieJournal } from "@/lib/journal/atomic-dexie-journal";
import { createDrainRunner } from "@/lib/sync/drain-runner";
import { createEvidenceTransport, evidenceVerifierFor } from "@/lib/sync/evidence-transport";
import { DOC, DOMAIN, PROFILE, json, server, sha256, trusted, UTC, type Answer } from "@/lib/sync/evidence-test-kit";

import { rewriteQueuedSegments, type QueuedSegment } from "../../../packages/editor-core/src/editor/rewrite-queued";
import { EvidenceSession } from "./evidence-session";
import { sheetCandidate } from "./LocalDocument";

/**
 * A journal an older editor left: Undo of a removed box was queued with the ids of the box's paragraphs inside the
 * slice, which the server refuses for good, and every later row is chained to it. The rows are sent in the form the
 * server takes, with the same text, changes, sources and times. The same for a `paste` mark without a source, which it
 * queued with `sourceId: null`. Invented text only.
 */

type Json = Record<string, unknown>;
type Block = { attrs: Json; content?: Block[] };
type Event = EvidenceSegment["events"][number];

const VERSIONS = [
  {
    version: 4, format: EDIT_STEP_FORMAT_V4, jcs: REVISION_ZERO_V4_JCS, hash: REVISION_ZERO_V4_SHA256,
    extensions: createEditorExtensionsV4, toTiptap: canonicalToTiptapV4,
  },
  {
    version: 5, format: EDIT_STEP_FORMAT_V5, jcs: REVISION_ZERO_V5_JCS, hash: REVISION_ZERO_V5_SHA256,
    extensions: createEditorExtensionsV5, toTiptap: canonicalToTiptapV5,
  },
] as const;

const open: { close(): void }[] = [];
afterEach(() => { open.splice(0).forEach((one) => one.close()); });

/** The event as the older editor wrote it: the `attr` steps of the box's paragraphs go back into the slice. */
function older(event: Event): { event: Event; kept: number[] } | null {
  const steps = structuredClone(event.steps) as unknown as Json[];
  const at = steps.findIndex((step) => ((step.slice as Block | undefined)?.content ?? []).some((block) => block.content?.some((child) => child.attrs?.nodeId === null)));
  if (at < 0) return null;
  const box = (steps[at]!.slice as Block).content!.find((block) => block.content?.some((child) => child.attrs?.nodeId === null))!;
  const kept = steps.map((_, i) => i);
  // The first `attr` step is the box's own; those of its paragraphs follow it.
  const own = steps.findIndex((step) => step.stepType === "attr");
  for (const [i, child] of box.content!.entries()) {
    child.attrs.nodeId = steps[own + 1 + i]!.value;
    kept.splice(kept.indexOf(own + 1 + i), 1);
  }
  return { event: { ...event, steps: kept.map((i) => steps[i]!) } as unknown as Event, kept };
}

const PASTE = '"pasteId":"11111111-1111-4111-8111-111111111111"';

/** The event as the older editor wrote it: `null` for the source a `paste` mark does not have. */
const emptied = (event: Event) => JSON.parse(JSON.stringify(event).replaceAll(PASTE, `${PASTE},"sourceId":null`)) as Event;

/** Puts the queue into the form an older editor left, straight into the database, and marks it refused. */
async function leaveOlder(journal: AtomicDexieJournal, damage?: (event: Event) => Event) {
  const { db } = journal as unknown as { db: Record<"pending" | "timings" | "meta", {
    toArray(): Promise<Json[]>; get(key: unknown): Promise<Json>; put(row: unknown): Promise<unknown>; delete(key: unknown): Promise<void>;
  }> };
  let previous: string | null = null;
  let refused: number | null = null;
  for (const row of (await db.pending.toArray()).sort((a, b) => Number(a.localSeq) - Number(b.localSeq))) {
    const tx = row.tx as Json & { segment: Uint8Array; segmentHash: string };
    const segment = JSON.parse(new TextDecoder().decode(tx.segment)) as EvidenceSegment;
    const timing = await db.timings.get(tx.segmentHash) as Json & { events: { stepOffsetsMs: number[] }[] };
    const events = segment.events.map((now, i) => {
      const event = emptied(now);
      if (JSON.stringify(event) !== JSON.stringify(now)) refused ??= Number(row.localSeq);
      const was = older(event);
      if (!was) return event;
      refused ??= Number(row.localSeq);
      timing.events[i]!.stepOffsetsMs = was.kept.map((step) => timing.events[i]!.stepOffsetsMs[step]!);
      return damage ? damage(was.event) : was.event;
    });
    if (refused === null) { previous = tx.segmentHash; continue; }
    const next = { ...segment, events, predecessorSegmentHash: previous ?? segment.predecessorSegmentHash };
    const bytes = new TextEncoder().encode(canonicalizeJcs(next as unknown as JcsJsonValue));
    previous = sha256(bytes);
    await db.timings.delete(tx.segmentHash);
    await db.timings.put({ ...timing, segmentHash: previous });
    await db.pending.put({ ...row, tx: { ...tx, segment: bytes, segmentHash: previous, clientTransactionId: `seg-${previous}` } });
  }
  if (refused === null) throw new Error("no row brings a box back");
  await db.meta.put({ ...(await db.meta.get(DOC)), state: "ERROR", refusedLocalSeq: refused });
}

const queueOf = async (journal: AtomicDexieJournal) => {
  const { db } = journal as unknown as { db: { pending: { toArray(): Promise<Json[]> }; timings: { toArray(): Promise<Json[]> }; snapshots: { get(key: string): Promise<Json> }; meta: { get(key: string): Promise<Json> } } };
  return { pending: await db.pending.toArray(), timings: await db.timings.toArray(), snapshot: await db.snapshots.get(DOC), meta: await db.meta.get(DOC) };
};
const segmentsOf = (rows: Json[]) => rows
  .map(({ tx }) => JSON.parse(new TextDecoder().decode((tx as { segment: Uint8Array }).segment)) as EvidenceSegment)
  .sort((a, b) => a.sequenceFrom - b.sequenceFrom);

describe.each(VERSIONS)("a row an older editor left in the queue, v$version", ({ version, format, jcs, hash, extensions, toTiptap }) => {
  function world() {
    let work: OpenedWork = {
      documentId: DOC, evidenceProfileId: PROFILE, evidenceDomainId: DOMAIN, receiptKeys: [trusted.key],
      currentRevision: 0, lastSequenceTo: 0, headSegmentHash: null, submitted: false, schemaVersion: version,
      document: new TextEncoder().encode(jcs), documentHash: hash, revisionZeroHash: hash,
    };
    const accepted: EvidenceSegment[] = [];
    const commit: Answer = async (body, accept) => {
      const bytes = decodeBase64(body.segments[0])!;
      const segment = JSON.parse(new TextDecoder().decode(bytes)) as EvidenceSegment;
      // The rule of the server: no block of a slice names an id, at any depth.
      for (const event of segment.events) expect(parseEditSteps(format, event.steps)).toMatchObject({ ok: true });
      // And its rule for marks: an attribute a mark does not have is absent.
      if (JSON.stringify(segment.events).includes('"sourceId":null')) return json(422, { error: "invalid_document" });
      const response = accept(body);
      const result = await response.clone().json();
      if (result.status === "committed") {
        accepted.push(segment);
        const document = decodeBase64(body.document)!;
        work = { ...work, currentRevision: result.revision, document, documentHash: sha256(document),
          headSegmentHash: sha256(bytes), lastSequenceTo: segment.events.at(-1)!.sequence };
      }
      return response;
    };
    const net = server(0, ...Array.from({ length: 12 }, () => commit));
    const journal = new AtomicDexieJournal("e".repeat(64), { indexedDB: new IDBFactory(), IDBKeyRange });
    open.push(journal);
    let serial = 0;
    const connect = (startOnline: boolean) => {
      let online = startOnline;
      const listeners = new Set<() => void>();
      const session = new EvidenceSession({
        journal, documentId: DOC, schemaVersion: version, now: () => new Date(UTC),
        newId: () => `aaaaaaaa-0000-4000-8000-${(++serial).toString(16).padStart(12, "0")}`,
        network: { online: () => online, onOnline: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } },
        storedProfile: (meta) => meta?.evidenceProfileId ?? null,
        open: async () => online ? { status: "opened", work } : { status: "unavailable", offline: true },
        replayer: () => createBrowserAcademicReplayer(version),
        createRunner: (opened, verified) => createDrainRunner<QueuedTransaction>({
          journal: drainJournalFor(journal, verified!),
          transport: createEvidenceTransport(net.fetchImpl, undefined, verified),
          verifyFor: evidenceVerifierFor(opened),
        }),
      });
      open.unshift(session);
      return {
        session,
        go(next: boolean) { online = next; if (next) listeners.forEach((fn) => fn()); },
      };
    };
    return { net, journal, connect, accepted };
  }

  async function ready(session: EvidenceSession) {
    const loaded = await session.load();
    if (loaded.kind !== "ready") throw new Error(`not ready: ${loaded.kind}`);
    return loaded.document;
  }

  /** Written without a network: a box, taken out and brought back by Undo, then one more sentence. */
  async function write(pasted = false) {
    const all = world();
    const { session, go } = all.connect(true);
    const document = await ready(session);
    await session.settled();
    go(false);
    const editor = new Editor({ element: null, extensions: extensions(), content: toTiptap(document as never) as object });
    editor.view.updateState(editor.state.reconfigure({ plugins: editor.extensionManager.plugins }));
    let at = Date.parse(UTC);
    editor.on("transaction", ({ transaction, appendedTransactions }) => {
      session.record([transaction, ...appendedTransactions], undefined, at += 1_000);
    });
    const save = async () => {
      session.edit();
      await session.propose(sheetCandidate(editor, version)!.doc);
    };
    const send = (tr: typeof editor.state.tr) => { editor.view.dispatch(tr); editor.view.dispatch(closeHistory(editor.state.tr)); };
    send(editor.state.tr.insertText("Prvidrugitrećizadnji", 1));
    for (const cut of [15, 10, 5]) send(editor.state.tr.split(cut));
    if (pasted) {
      const at = editor.state.doc.child(0).nodeSize + 1;
      send(editor.state.tr.replaceWith(at, at + 5, editor.schema.text("drugi", [editor.schema.marks.paste!.create({ pasteId: "11111111-1111-4111-8111-111111111111" })])));
    }
    const { doc, schema } = editor.state;
    const from = doc.child(0).nodeSize;
    send(editor.state.tr.wrap(doc.resolve(from + 1).blockRange(doc.resolve(from + doc.child(1).nodeSize + 1))!,
      [{ type: schema.nodes.box!, attrs: { kind: "remark" } }]));
    await save();
    send(editor.state.tr.delete(from, from + editor.state.doc.child(1).nodeSize));
    expect(editor.commands.undo()).toBe(true);
    await save();
    send(editor.state.tr.insertText(" Kraj.", editor.state.doc.content.size - 1));
    await save();
    editor.destroy();
    session.close();
    const good = await queueOf(all.journal);
    expect(good.pending).toHaveLength(3);
    expect(all.net.calls).toHaveLength(0);
    return { ...all, good };
  }

  /** Every change with its order, source and times, and the document after it: all but the form of the steps. */
  const facts = (segments: EvidenceSegment[]) => segments.map(({ predecessorSegmentHash: _p, events, ...rest }) => (
    { ...rest, events: events.map(({ steps: _s, ...event }) => event) }));

  /** The steps of every change; `attr` steps set different blocks, so their order among themselves says nothing. */
  const stepsOf = (segments: EvidenceSegment[]) => segments.map(({ events }) => events.map(({ steps }) => [
    ...steps.filter((step) => step.stepType !== "attr"),
    ...steps.filter((step) => step.stepType === "attr").sort((a, b) => Number(a.pos) - Number(b.pos)),
  ]));

  it("is sent when the work opens, and the rows behind it", async () => {
    const { journal, connect, accepted, good, net } = await write();
    await leaveOlder(journal);
    const stuck = await queueOf(journal);
    expect(segmentsOf(stuck.pending).some((segment) => segment.events.some((event) => !parseEditSteps(format, event.steps).ok))).toBe(true);

    const { session } = connect(true);
    expect(await ready(session)).toEqual(good.snapshot.document);
    await session.settled();
    expect(session.snapshot().state).toBe("SYNCED");
    expect(net.calls).toHaveLength(3);
    // The same steps the corrected recorder writes for these changes.
    expect(stepsOf(accepted)).toEqual(stepsOf(segmentsOf(good.pending)));
    expect(facts(accepted)).toEqual(facts(segmentsOf(stuck.pending)));
    const after = await queueOf(journal);
    expect(after.pending).toHaveLength(0);
    expect(after.snapshot.document).toEqual(good.snapshot.document);
    expect(after.meta.refusedLocalSeq).toBeUndefined();
  });

  it("is sent with the text pasted without a source, in the same row and in one before it", async () => {
    const { journal, connect, accepted, good, net } = await write(true);
    expect(JSON.stringify(segmentsOf(good.pending))).toContain(PASTE);
    expect(JSON.stringify(segmentsOf(good.pending))).not.toContain('"sourceId":null');
    await leaveOlder(journal);
    const stuck = await queueOf(journal);
    expect(segmentsOf(stuck.pending).map((segment) => JSON.stringify(segment).includes('"sourceId":null'))).toEqual([true, true, false]);

    const { session } = connect(true);
    expect(await ready(session)).toEqual(good.snapshot.document);
    await session.settled();
    expect(session.snapshot().state).toBe("SYNCED");
    expect(net.calls).toHaveLength(3);
    expect(stepsOf(accepted)).toEqual(stepsOf(segmentsOf(good.pending)));
    expect(facts(accepted)).toEqual(facts(segmentsOf(stuck.pending)));
    const after = await queueOf(journal);
    expect(after.pending).toHaveLength(0);
    expect(after.snapshot.document).toEqual(good.snapshot.document);
    expect(after.meta.refusedLocalSeq).toBeUndefined();
  });

  it("is sent when the network comes back after the work was opened without it", async () => {
    const { journal, connect, accepted, good } = await write();
    await leaveOlder(journal);
    const { session, go } = connect(false);
    expect(await ready(session)).toEqual(good.snapshot.document);
    expect(session.snapshot().state).toBe("ERROR");
    go(true);
    await session.settled();
    expect(session.snapshot().state).toBe("SYNCED");
    expect(stepsOf(accepted)).toEqual(stepsOf(segmentsOf(good.pending)));
    expect(facts(accepted)).toEqual(facts(segmentsOf(good.pending)));
  });

  it("takes the old row's place in one write: base, times and restore label move, a stale or partial write changes nothing", async () => {
    const { journal } = await write();
    await leaveOlder(journal);
    const { db } = journal as unknown as { db: { restoreIntents: { add(row: unknown): Promise<unknown>; toArray(): Promise<Json[]> } } };
    const before = await queueOf(journal);
    const rows = [...before.pending].sort((a, b) => Number(a.localSeq) - Number(b.localSeq)).map((row) => row.tx as QueuedSegment);
    const label = { documentId: DOC, segmentHash: rows[2]!.segmentHash, fromRevision: 1, confirmedRevision: null };
    await db.restoreIntents.add(label);
    const opening = (await journal.readVerifiedWork(DOC))!;
    const rewritten = (await rewriteQueuedSegments(rows, JSON.parse(jcs), version))!;
    expect(rewritten.map(({ was }) => was)).toEqual(rows.slice(1).map(({ segmentHash }) => segmentHash));
    const seq = Number(before.meta.localSeq);
    await expect(journal.replaceQueuedSegments(DOC, rewritten, seq - 1, opening)).rejects.toMatchObject({ code: "stale_local_sequence" });
    await expect(journal.replaceQueuedSegments(DOC, rewritten.slice(0, 1), seq, opening)).rejects.toMatchObject({ code: "not_queued" });
    await expect(journal.replaceQueuedSegments(DOC, rewritten.slice(1), seq, opening)).rejects.toMatchObject({ code: "chain_broken" });
    expect(await queueOf(journal)).toEqual(before);

    const meta = await journal.replaceQueuedSegments(DOC, rewritten, seq, opening);
    expect(meta).toMatchObject({ state: "LOCAL_DURABLE", localSeq: seq + 1 });
    expect(meta.refusedLocalSeq).toBeUndefined();
    const after = await queueOf(journal);
    expect(after.snapshot).toEqual(before.snapshot);
    const place = ({ tx, ...row }: Json) => ({ ...row, document: (tx as Json).document, base: (tx as Json).baseRevision });
    expect(after.pending.map(place)).toEqual(before.pending.map(place));
    expect(await db.restoreIntents.toArray()).toEqual([{ ...label, segmentHash: rewritten[1]!.sha256 }]);
    // One time for each step, and each added step has the time of the step it came from.
    const { events } = after.timings.find((timing) => timing.segmentHash === rewritten[0]!.sha256) as { events: { stepOffsetsMs: number[] }[] };
    const old = before.timings.find((timing) => timing.segmentHash === rewritten[0]!.was) as typeof after.timings[number] & { events: { stepOffsetsMs: number[] }[] };
    expect(events.map(({ stepOffsetsMs }) => stepOffsetsMs))
      .toEqual(rewritten[0]!.origins.map((origins, event) => origins.map((step) => old.events[event]!.stepOffsetsMs[step])));
    expect(after.timings).toHaveLength(before.timings.length);
    // Read again from the start, the journal is whole.
    expect((await journal.readEvidence(DOC, opening)).pending).toHaveLength(3);
  });

  it("stays exactly as it was when it does not replay to the recorded text", async () => {
    const { journal, connect, accepted, good } = await write();
    // Another id in the box: a well-formed row whose steps do not lead to the document it names.
    await leaveOlder(journal, (event) => JSON.parse(JSON.stringify(event).replace(
      /("type":"paragraph"[^[]*?"nodeId":"|"nodeId":")[0-9a-f-]{36}"/, `$1${"d".repeat(8)}-0000-4000-8000-${"d".repeat(12)}"`)) as Event);
    const before = await queueOf(journal);
    const { session } = connect(true);
    expect(await ready(session)).toEqual(good.snapshot.document);
    await session.settled();
    expect(session.snapshot().state).toBe("ERROR");
    // The good row in front was sent; the refused one and the one behind it are byte for byte the same.
    expect(accepted).toHaveLength(1);
    const after = await queueOf(journal);
    expect(after.pending).toEqual(before.pending.slice(1).map((row) => expect.objectContaining({ tx: row.tx })));
    expect(after.snapshot.document).toEqual(good.snapshot.document);
  });
});
