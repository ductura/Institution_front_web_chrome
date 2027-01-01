import { createHash } from "node:crypto";

import type { Node as PmNode } from "@tiptap/pm/model";
import { Transform } from "@tiptap/pm/transform";
import { describe, expect, it } from "vitest";

import { createEditStepsV1Replayer, removedRangeSha256 } from "../../../packages/editor-core/src/document/forensics/replay/edit-steps-v1-replayer";
import { createBrowserReplayStepsV1 } from "./replay-steps";
import { EDIT_STEP_FORMAT_V1 } from "@/domain/document/edit-step";
import { REVISION_ZERO_JCS } from "@/domain/document/revision-zero";
import {
  canonicalEvidenceSegmentV2,
  EVIDENCE_CANONICALIZATION_V2,
  EVIDENCE_HASH_ALGORITHM_V2,
  EVIDENCE_SEGMENT_SCHEMA_V2,
  type EvidenceSourceV2,
  type EvidenceStepV2,
} from "@/domain/forensics/evidence-segment-v2";
import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";
import { runReplay } from "./replay-run";

import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import { buildReplayTimeline, evidenceKindOf, type ReplayEvidenceKind, type ReplayTimelineInput, WHOLE_DOCUMENT_EVERY_SEGMENTS } from "./replay-timeline";

// Synthetic only: invented ids and filler text, no real work or person.
const A = "aaaaaaaa-0000-4000-8000-000000000001";
const B = "aaaaaaaa-0000-4000-8000-000000000002";
const C = "aaaaaaaa-0000-4000-8000-000000000003";
const D = "aaaaaaaa-0000-4000-8000-000000000004";
const text = (value: string) => ({ type: "text", text: value, marks: [] });
const START: JcsJsonValue = {
  schemaVersion: 1,
  nodes: [
    { type: "paragraph", id: A, children: [text("Odlomak A lorem.")] },
    { type: "heading", id: B, level: 2, children: [text("Odlomak B")] },
    { type: "paragraph", id: C, children: [text("Odlomak C ipsum.")] },
  ],
};

const server = createEditStepsV1Replayer();
const steps = createBrowserReplayStepsV1();
const schema = server.load(START).type.schema;
const sha = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const jcs = (document: PmNode) => canonicalizeJcs(server.toCanonical(document));
type ViewNode = { text?: string; attrs?: { nodeId?: unknown }; content?: ViewNode[] };
const blocksOf = (view: JcsJsonValue) => (view as ViewNode).content ?? [];
const firstText = (view: JcsJsonValue) => blocksOf(view)[0]?.content?.[0]?.text;

type Edit = { source?: EvidenceSourceV2; edit: (tr: Transform) => void };
type SegmentPlan = { at: string; until?: string; events: Edit[]; from?: PmNode };

/**
 * A record as capture writes it: each segment a list of events, each event
 * the steps of one transaction and the hash of each removed range. `from`
 * starts a segment from another document (a break in the chain).
 */
function record(start: PmNode, plans: SegmentPlan[]) {
  const segments: string[] = [];
  const hashes: string[] = [];
  const ends: PmNode[] = [];
  let document = start;
  let sequence = 0;
  for (const [index, plan] of plans.entries()) {
    document = plan.from ?? document;
    const initial = sha(jcs(document));
    const events = plan.events.map(({ source, edit }) => {
      const tr = new Transform(document);
      edit(tr);
      const json = tr.steps.map((step, i) => {
        const value = step.toJSON() as Record<string, unknown>;
        if (value.stepType === "replace" && (value.to as number) > (value.from as number) && !value.structure) {
          value.removedSha256 = removedRangeSha256(tr.docs[i], value.from as number, value.to as number);
        }
        return JSON.parse(JSON.stringify(value)) as EvidenceStepV2;
      });
      const before = sha(jcs(document));
      document = tr.doc;
      sequence++;
      return { sequence, source: source ?? "editor", steps: json, beforeDocumentHash: before, afterDocumentHash: sha(jcs(document)) };
    });
    const payload = canonicalEvidenceSegmentV2({
      evidenceSchema: EVIDENCE_SEGMENT_SCHEMA_V2,
      canonicalization: EVIDENCE_CANONICALIZATION_V2,
      hashAlgorithm: EVIDENCE_HASH_ALGORITHM_V2,
      documentId: "doc-ana-z1",
      sessionId: "session-ana",
      segmentId: `segment-${index + 1}`,
      sequenceFrom: events[0].sequence,
      sequenceTo: events[events.length - 1].sequence,
      observedStartedAt: `2026-10-20T${plan.at}:00.000Z`,
      observedEndedAt: `2026-10-20T${plan.until ?? plan.at}:00.000Z`,
      initialDocumentHash: initial,
      finalDocumentHash: sha(jcs(document)),
      predecessorSegmentHash: hashes.at(-1) ?? null,
      events,
      captureContext: { editorModel: "prosemirror", transactionFormat: EDIT_STEP_FORMAT_V1 },
      evidenceProfileId: "standard-v1",
    });
    segments.push(payload);
    hashes.push(sha(payload));
    ends.push(document);
  }
  return { segments, hashes, ends, head: hashes.length ? { segmentHash: hashes.at(-1)!, segmentCount: hashes.length } : null };
}

const start = server.load(START);
const input = (r: ReturnType<typeof record>, over: Partial<ReplayTimelineInput> = {}): ReplayTimelineInput => ({
  startDocument: jcs(start),
  segments: r.segments,
  head: r.head,
  resumeDocuments: {},
  sessionBreakAboveMinutes: 30,
  ...over,
});
const build = (r: ReturnType<typeof record>, over: Partial<ReplayTimelineInput> = {}) =>
  buildReplayTimeline(input(r, over), steps);

describe("buildReplayTimeline (DAN-344 §4, D-143)", () => {
  it("gives one change per step in chain order, with its kind, source, minute and blocks", async () => {
    const r = record(start, [
      { at: "10:00", until: "10:02", events: [
        { edit: (tr) => tr.insert(17, schema.text("X")).insert(18, schema.text("Y")) },
        { edit: (tr) => tr.delete(27, 28) },
        { source: "paste", edit: (tr) => tr.replaceWith(19, 26, schema.text("Zamjena")) },
        { edit: (tr) => tr.addMark(2, 5, schema.marks.bold.create()) },
        { edit: (tr) => tr.setBlockType(1, 1, schema.nodes.heading, { level: 1, nodeId: A }) },
      ] },
    ]);
    const timeline = await build(r);
    if (!timeline.ok) throw new Error(timeline.reason);
    expect(timeline.changes.map((c) => [c.index, c.sequence, c.kind, c.source, c.blockIds.join()])).toStrictEqual([
      [1, 1, "insert", "editor", A],
      [2, 1, "insert", "editor", A],
      [3, 2, "delete", "editor", B],
      // Ends A and starts B: both blocks, one change.
      [4, 3, "replace", "paste", `${A},${B}`],
      [5, 4, "format", "editor", A],
      [6, 5, "structure", "editor", A],
    ]);
    expect(timeline.changes.every((c) => c.evidenceKind === "observed")).toBe(true);
    expect(timeline.changes[0].minute).toStrictEqual({ from: "2026-10-20T10:00:00.000Z", to: "2026-10-20T10:02:00.000Z" });
    // Character by character: the document after each step.
    expect(firstText(timeline.documentAt(1))).toBe("Odlomak A lorem.X");
    expect(firstText(timeline.documentAt(2))).toBe("Odlomak A lorem.XY");
    expect(timeline.documentAt(0)).toStrictEqual(start.toJSON());
    expect(timeline.documentAt(6)).toStrictEqual(r.ends[0].toJSON());
    expect(() => timeline.documentAt(7)).toThrow(RangeError);
    expect(timeline.end).toBe("complete");
  });

  it("starts at revision 0 without a gap, and marks a record that starts later", async () => {
    const zero = server.load(JSON.parse(REVISION_ZERO_JCS) as JcsJsonValue);
    const r = record(zero, [{ at: "10:00", events: [{ edit: (tr) => tr.insert(1, schema.text("L")) }] }]);
    const fromZero = await buildReplayTimeline(input(r, { startDocument: REVISION_ZERO_JCS }), steps);
    expect(fromZero.ok && fromZero.markers).toStrictEqual([]);
    const later = await build(record(start, [{ at: "10:00", events: [{ edit: (tr) => tr.insert(17, schema.text("X")) }] }]));
    expect(later.ok && later.markers).toStrictEqual([{ kind: "gap", beforeIndex: 1, resumed: true }]);
  });

  it("marks a pause only above P-01 and gives it no duration", async () => {
    const r = record(start, [
      { at: "10:00", events: [{ edit: (tr) => tr.insert(17, schema.text("X")) }] },
      { at: "10:30", events: [{ edit: (tr) => tr.insert(18, schema.text("Y")) }] },
      { at: "11:01", events: [{ edit: (tr) => tr.insert(19, schema.text("Z")) }] },
    ]);
    const timeline = await build(r);
    // 10:00 to 10:30 is exactly P-01: no pause; 10:30 to 11:01 is above it.
    expect(timeline.ok && timeline.markers.filter((m) => m.kind === "pause")).toStrictEqual([{ kind: "pause", beforeIndex: 3 }]);
  });

  it("resumes after a break only from a document of exactly the next segment's start hash", async () => {
    const elsewhere = server.load({
      schemaVersion: 1,
      nodes: [{ type: "paragraph", id: A, children: [text("Drugi tekst.")] }, { type: "paragraph", id: D, children: [] }],
    } as JcsJsonValue);
    const r = record(start, [
      { at: "10:00", events: [{ edit: (tr) => tr.insert(17, schema.text("X")) }] },
      { at: "10:05", from: elsewhere, events: [{ edit: (tr) => tr.insert(13, schema.text("!")) }] },
    ]);
    const resumed = await build(r, { resumeDocuments: { [sha(jcs(elsewhere))]: jcs(elsewhere) } });
    if (!resumed.ok) throw new Error(resumed.reason);
    expect(resumed.markers).toContainEqual({ kind: "gap", beforeIndex: 2, resumed: true });
    expect(resumed.changes).toHaveLength(2);
    expect(resumed.end).toBe("complete");
    expect(resumed.documentAt(2)).toStrictEqual(r.ends[1].toJSON());

    const stopped = await build(r);
    if (!stopped.ok) throw new Error(stopped.reason);
    expect(stopped.markers).toContainEqual({ kind: "gap", beforeIndex: 2, resumed: false });
    expect(stopped.changes).toHaveLength(1);
    expect(stopped.end).toBe("stopped");

    // A text under another hash is no checkpoint for this break.
    const wrong = await build(r, { resumeDocuments: { [sha(jcs(elsewhere))]: jcs(start) } });
    expect(wrong.ok && wrong.end).toBe("stopped");
  });

  it("gives no timeline at all when one byte, the head, the start or a step is not the record", async () => {
    const r = record(start, [
      { at: "10:00", events: [{ edit: (tr) => tr.insert(17, schema.text("X")) }] },
      { at: "10:01", events: [{ edit: (tr) => tr.delete(27, 28) }] },
    ]);
    const changed = r.segments[1].replace("T10:01", "T10:02");
    expect(changed).not.toBe(r.segments[1]);
    expect(await build(r, { segments: [r.segments[0], changed] })).toStrictEqual({ ok: false, reason: "chain_mismatch" });
    expect(await build(r, { segments: [r.segments[0], `${r.segments[1]} `] })).toStrictEqual({ ok: false, reason: "invalid_segment", segment: 1 });
    expect(await build(r, { head: { segmentHash: r.hashes[0], segmentCount: 1 } })).toStrictEqual({ ok: false, reason: "chain_mismatch" });
    expect(await build(r, { startDocument: REVISION_ZERO_JCS })).toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
    expect(await build(r, { startDocument: null })).toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
  });

  it("gives no timeline when a chain that verifies has a step that does not produce its recorded document", async () => {
    const r = record(start, [{ at: "10:00", events: [{ edit: (tr) => tr.insert(17, schema.text("X")) }] }]);
    // Resealed so the chain and head verify: only the replay can find it.
    const reseal = (change: (segment: Record<string, unknown>) => void) => {
      const segment = JSON.parse(r.segments[0]) as Record<string, unknown>;
      change(segment);
      const payload = canonicalizeJcs(segment as JcsJsonValue);
      return build(r, { segments: [payload], head: { segmentHash: sha(payload), segmentCount: 1 } });
    };
    const other = sha("drugi dokument");
    expect(await reseal((s) => {
      const events = s.events as { afterDocumentHash: string }[];
      events[0].afterDocumentHash = other;
      s.finalDocumentHash = other;
    })).toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
    expect(await reseal((s) => {
      const events = s.events as { steps: { slice?: { content: { text?: string }[] } }[] }[];
      events[0].steps[0].slice!.content[0].text = "Y";
    })).toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
    expect(await reseal((s) => {
      const events = s.events as { steps: { from: number; to: number }[] }[];
      events[0].steps[0].from = 900;
      events[0].steps[0].to = 900;
    })).toStrictEqual({ ok: false, reason: "step_failed", segment: 0 });
  });

  it("marks the first change of a segment committed over a conflict, and fails closed on a mark of no segment (KR-V4-RESOLUTION)", async () => {
    const r = record(start, [
      { at: "10:00", events: [{ edit: (tr) => tr.insert(17, schema.text("X")) }] },
      { at: "10:01", events: [{ edit: (tr) => tr.insert(18, schema.text("Y")) }, { edit: (tr) => tr.insert(19, schema.text("Z")) }] },
    ]);
    const keep = { kind: "keep_local", conflictBaseRevision: 3 } as const;
    const marked = await build(r, { resolutions: { [r.hashes[1]]: keep } });
    if (!marked.ok) throw new Error(marked.reason);
    expect(marked.markers.filter((m) => m.kind === "resolution")).toStrictEqual([
      { kind: "resolution", beforeIndex: 2, conflictBaseRevision: 3 },
    ]);
    // The mark explains a change; the changes and documents are the record's own.
    const plain = await build(r);
    if (!plain.ok) throw new Error(plain.reason);
    expect(marked.changes).toStrictEqual(plain.changes);
    expect(marked.documentAt(3)).toStrictEqual(r.ends[1].toJSON());

    expect(await build(r, { resolutions: { [sha("drugi segment")]: keep } })).toStrictEqual({ ok: false, reason: "invalid_segment" });
    const bad = { kind: "keep_local", conflictBaseRevision: -1 } as const;
    expect(await build(r, { resolutions: { [r.hashes[0]]: bad } })).toStrictEqual({ ok: false, reason: "invalid_segment" });
  });

  it("is empty for an empty record", async () => {
    const timeline = await buildReplayTimeline(
      { startDocument: null, segments: [], head: null, resumeDocuments: {}, sessionBreakAboveMinutes: 30 }, steps);
    expect(timeline.ok && timeline.changes).toStrictEqual([]);
  });

  it("gives a block's history with the text before and after, a change across two blocks in both", async () => {
    const r = record(start, [
      { at: "10:00", events: [
        { edit: (tr) => tr.insert(17, schema.text("X")) },
        { edit: (tr) => tr.delete(10, 22) },
      ] },
    ]);
    const timeline = await build(r);
    if (!timeline.ok) throw new Error(timeline.reason);
    expect(timeline.blockHistory(A)).toStrictEqual([
      { index: 1, before: "Odlomak A lorem.", after: "Odlomak A lorem.X", removed: "", inserted: "X" },
      { index: 2, before: "Odlomak A lorem.X", after: "Odlomak Alomak B", removed: " lorem.X", inserted: "lomak B" },
    ]);
    expect(timeline.blockHistory(B)).toStrictEqual([
      { index: 2, before: "Odlomak B", after: null, removed: "Odlomak B", inserted: "" },
    ]);
    expect(timeline.blockHistory(C)).toStrictEqual([]);
  });

  it("does not put a split block's text on the wrong block", async () => {
    const r = record(start, [
      { at: "10:00", events: [{ edit: (tr) =>
        tr.split(9, 1, [{ type: schema.nodes.paragraph, attrs: { nodeId: null } }]).setNodeAttribute(10, "nodeId", D) }] },
    ]);
    const timeline = await build(r);
    if (!timeline.ok) throw new Error(timeline.reason);
    expect(timeline.changes.map((c) => [c.kind, c.blockIds.join()])).toStrictEqual([["structure", A], ["structure", D]]);
    // The split leaves A with its first part; the rest is in the new block, which has no id until the next step.
    expect(timeline.blockHistory(A)).toStrictEqual([
      { index: 1, before: "Odlomak A lorem.", after: "Odlomak ", removed: "A lorem.", inserted: "" },
    ]);
    // D did not exist before it was named: `before` is null, so the text is not shown as typed into another block.
    expect(timeline.blockHistory(D)).toStrictEqual([
      { index: 2, before: null, after: "A lorem.", removed: "", inserted: "A lorem." },
    ]);
    expect(timeline.blockHistory(B)).toStrictEqual([]);
    // Between the two steps the new block has no id yet: still shown, never refused.
    expect(blocksOf(timeline.documentAt(1)).map((b) => b.attrs?.nodeId ?? null)).toStrictEqual([A, null, B, C]);
    expect(blocksOf(timeline.documentAt(1))[1].content?.[0]?.text).toBe("A lorem.");
    expect(timeline.documentAt(2)).toStrictEqual(r.ends[0].toJSON());
  });

  it("carries no field that measures time, speed or a person", async () => {
    const timeline = await build(record(start, [{ at: "10:00", events: [{ edit: (tr) => tr.insert(17, schema.text("X")) }] }]));
    if (!timeline.ok) throw new Error(timeline.reason);
    const fields = new Set([...timeline.changes, ...timeline.markers].flatMap((item) => Object.keys(item)));
    expect([...fields].sort()).toStrictEqual(
      ["beforeIndex", "blockIds", "evidenceKind", "index", "kind", "minute", "resumed", "segment", "sequence", "source"].filter((f) =>
        fields.has(f)));
    for (const forbidden of ["duration", "speed", "rate", "ms", "seconds", "author", "score"]) {
      expect([...fields].some((f) => f.toLowerCase().includes(forbidden))).toBe(false);
    }
  });
});

describe("buildReplayTimeline checks every event though it compares digests together (ARH-R1)", () => {
  const typed = (n: number): Edit[] =>
    Array.from({ length: n }, () => ({ edit: (tr: Transform) => void tr.insert(17, schema.text("x")) }));
  type Events = { beforeDocumentHash: string; afterDocumentHash: string; steps: { from: number; to: number }[] }[];

  /** The record with segment `at` changed and every later segment sealed again, so chain and head verify. */
  const reseal = (r: ReturnType<typeof record>, at: number, change: (events: Events) => void) => {
    const segments: string[] = [];
    let previous: string | null = null;
    for (const [i, text] of r.segments.entries()) {
      const segment = JSON.parse(text) as Record<string, unknown>;
      if (i === at) change(segment.events as Events);
      segment.predecessorSegmentHash = previous;
      const payload = canonicalizeJcs(segment as JcsJsonValue);
      segments.push(payload);
      previous = sha(payload);
    }
    return { segments, head: { segmentHash: previous!, segmentCount: segments.length } };
  };
  /** Event `n` records a hash its text does not have, and the event after it begins from that same hash. */
  const wrongAt = (n: number) => (events: Events) => {
    events[n]!.afterDocumentHash = sha("drugi dokument");
    events[n + 1]!.beforeDocumentHash = sha("drugi dokument");
  };

  it("refuses a wrong hash in the middle of a segment, though its links, its end and the chain are right", async () => {
    const r = record(start, [
      { at: "10:00", events: typed(3) },
      { at: "10:01", events: typed(100) },
      { at: "10:02", events: typed(3) },
    ]);
    expect((await build(r, reseal(r, 1, () => {}))).ok).toBe(true);
    for (const [at, n] of [[0, 0], [0, 1], [1, 0], [1, 30], [1, 31], [1, 32], [1, 98], [2, 1]] as const) {
      expect(await build(r, reseal(r, at, wrongAt(n))), `segment ${at}, event ${n}`)
        .toStrictEqual({ ok: false, reason: "document_mismatch", segment: at });
    }
  });

  it("names the first failure of the record: a wrong hash before a step that fails", async () => {
    const r = record(start, [{ at: "10:00", events: typed(4) }]);
    const failing = (events: Events) => {
      events[2]!.steps[0]!.from = 900;
      events[2]!.steps[0]!.to = 900;
    };
    expect(await build(r, reseal(r, 0, failing))).toStrictEqual({ ok: false, reason: "step_failed", segment: 0 });
    expect(await build(r, reseal(r, 0, (events) => {
      wrongAt(0)(events);
      failing(events);
    }))).toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
  });

  it("does not run a long segment to its end before it compares", async () => {
    const r = record(start, [{ at: "10:00", events: typed(500) }]);
    let run = 0;
    const counted = { ...steps, steps: (document: PmNode, event: Parameters<typeof steps.steps>[1]) => (run++, steps.steps(document, event)) };
    const result = await buildReplayTimeline(input(r, reseal(r, 0, wrongAt(3))), counted);
    expect(result).toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
    expect(run).toBeLessThan(50);
  });

  it("reads whole the end of every fiftieth segment and of the record, and refuses when reused bytes are wrong or refuse", async () => {
    const count = 2 * WHOLE_DOCUMENT_EVERY_SEGMENTS + 3;
    const minute = (i: number) => `${String(10 + Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}`;
    const r = record(start, Array.from({ length: count }, (_, i) => ({ at: minute(i), events: typed(1) })));
    const reused: string[] = [];
    const watched = { ...steps, canonicalBytes: (document: PmNode) => (reused.push(jcs(server.load(steps.toCanonical(document)))), steps.canonicalBytes!(document)) };
    expect((await buildReplayTimeline(input(r), watched)).ok).toBe(true);
    const whole = r.ends.flatMap((end, i) => (reused.includes(jcs(end)) ? [] : [i + 1]));
    expect(whole).toEqual([WHOLE_DOCUMENT_EVERY_SEGMENTS, 2 * WHOLE_DOCUMENT_EVERY_SEGMENTS, count]);

    const wrong = { ...steps, canonicalBytes: (document: PmNode) => new Uint8Array([...steps.canonicalBytes!(document), 32]) };
    expect(await buildReplayTimeline(input(r), wrong)).toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
    const refusing = { ...steps, canonicalBytes: () => { throw new Error("invalid_document"); } };
    expect(await buildReplayTimeline(input(r), refusing)).toStrictEqual({ ok: false, reason: "step_failed", segment: 0 });
  });

  it("never takes the start or a resumed document from reused bytes", async () => {
    const elsewhere = server.load({ schemaVersion: 1, nodes: [{ type: "paragraph", id: D, children: [text("Drugi ogledni početak rada.")] }] });
    const r = record(start, [{ at: "10:00", events: typed(2) }, { at: "10:01", from: elsewhere, events: typed(2) }]);
    const reused: string[] = [];
    const watched = { ...steps, canonicalBytes: (document: PmNode) => (reused.push(jcs(server.load(steps.toCanonical(document)))), steps.canonicalBytes!(document)) };
    const result = await buildReplayTimeline(input(r, { resumeDocuments: { [sha(jcs(elsewhere))]: jcs(elsewhere) } }), watched);
    expect(result.ok && result.end).toBe("complete");
    expect(reused.length).toBeGreaterThan(0);
    for (const whole of [start, elsewhere, r.ends.at(-1)!]) expect(reused).not.toContain(jcs(whole));
  });

  it("reads whole the last document of a replay that stops at a gap", async () => {
    const elsewhere = record(start, [{ at: "10:00", events: typed(1) }, { at: "10:01", events: typed(1) }]);
    // The second segment begins from a document that is not the end of the first, and that document is not here.
    const other = server.load({ schemaVersion: 1, nodes: [{ type: "paragraph", id: D, children: [text("Drugi ogledni početak rada.")] }] });
    const r = record(start, [{ at: "10:00", events: typed(1) }, { at: "10:01", from: other, events: typed(1) }]);
    const whole = async (from: typeof r) => {
      let seen = 0;
      const counted = { ...steps, toCanonical: (document: PmNode) => (seen++, steps.toCanonical(document)) };
      const result = await buildReplayTimeline(input(from), counted);
      return [result.ok && result.end, seen];
    };
    expect(await whole(r)).toEqual(["stopped", 2]);
    expect(await whole(elsewhere)).toEqual(["complete", 2]);
  });
});

describe("buildReplayTimeline on a long work (ARH-R1)", () => {
  /** The position just before the end of top-level block `i` of `doc`. */
  const endOf = (doc: PmNode, i: number) => {
    let pos = 0;
    for (let k = 0; k < i; k++) pos += doc.child(k).nodeSize;
    return pos + doc.child(i).nodeSize - 1;
  };
  const letters = "abcdefghijklmnopqrstuvwxyz";
  // 3000 one-letter events, round-robin into the three blocks, in 30 segments: invented filler only.
  const plans: SegmentPlan[] = Array.from({ length: 30 }, (_, s) => ({
    at: `1${Math.floor(s / 10)}:${String((s % 10) * 5).padStart(2, "0")}`,
    events: Array.from({ length: 100 }, (_, e) => {
      const n = s * 100 + e;
      return { edit: (tr: Transform) => void tr.insert(endOf(tr.doc, n % 3), schema.text(letters[n % 26]!)) };
    }),
  }));

  it("reads each block's history from its own changes only, the same as filtering every change", async () => {
    const r = record(start, plans);
    const timeline = await build(r);
    if (!timeline.ok) throw new Error(timeline.reason);
    const { changes } = timeline;
    expect(changes).toHaveLength(3000);
    const ids = [A, B, C, D];
    const expected = new Map(ids.map((id) => [id, changes.filter((c) => c.blockIds.includes(id)).map((c) => c.index)]));

    // Count every read of a change's blocks while all histories are read: filtering would read N per block (B×N).
    let reads = 0;
    for (const change of changes) {
      const blockIds = change.blockIds;
      Object.defineProperty(change, "blockIds", { get: () => (reads++, blockIds) });
    }
    const histories = new Map(ids.map((id) => [id, timeline.blockHistory(id)]));
    expect(reads).toBeLessThanOrEqual(changes.length);

    const finalBlocks = blocksOf(timeline.documentAt(changes.length));
    for (const [i, id] of ids.entries()) {
      const history = histories.get(id)!;
      expect(history.map((h) => h.index)).toStrictEqual(expected.get(id));
      if (id === D) {
        expect(history).toStrictEqual([]);
        continue;
      }
      expect(history).toHaveLength(1000);
      // Each change's text follows the one before it, letter by letter, and ends in the block's final text.
      expect(history[0]!.before).toBe(blocksOf(timeline.documentAt(0))[i]?.content?.[0]?.text);
      for (const [k, h] of history.entries()) {
        if (k > 0) expect(h.before).toBe(history[k - 1]!.after);
        expect(h.removed).toBe("");
        expect(h.inserted).toBe(letters[(h.index - 1) % 26]);
      }
      expect(history.at(-1)!.after).toBe(finalBlocks[i]?.content?.[0]?.text);
    }
  }, 60_000);
});

describe("the kind of evidence of a signed source (R-61, D-343)", () => {
  // Every source by name: a new one does not compile until someone decides what it says.
  const KINDS: Record<EvidenceSourceV4, ReplayEvidenceKind | null> = {
    editor: "observed", paste: "observed", cut: "observed", drop: "observed", composition: "observed",
    "system-replacement": "observed", "keyless-input": "observed", "citation-form": "observed",
    import: "imported", unattributed: null, "ai-transfer": null,
  };

  it.each(Object.entries(KINDS))("%s", (source, kind) => {
    expect(evidenceKindOf(source as EvidenceSourceV4)).toBe(kind);
  });

  it("says the same of an input without a key as of a typed one", () => {
    expect(evidenceKindOf("keyless-input")).toBe(evidenceKindOf("editor"));
  });
});

/**
 * R-61: the invariant of the replay as one table. A record that cannot be checked gives a reason and nothing to show;
 * a break with no document to go on from ends the replay there. Neither ever gives the text written after the fault.
 */
describe("a fault stops the replay and never gives the text after it (R-61)", () => {
  const type = (at: number, value: string): Edit => ({ edit: (tr) => tr.insert(at, schema.text(value)) });
  const sound = record(start, [
    { at: "10:00", events: [type(17, "X")] },
    { at: "10:01", events: [type(18, "Y")] },
    { at: "10:02", events: [type(19, "Z")] },
  ]);
  type Segment = {
    initialDocumentHash: string; finalDocumentHash: string; predecessorSegmentHash: string | null;
    captureContext: { transactionFormat: string };
    events: { beforeDocumentHash: string; afterDocumentHash: string; steps: { from: number; to: number }[] }[];
  };
  /** Segment `at` changed and the chain sealed again from there, so only the replay itself can find the fault. */
  const resealed = (at: number, change: (segment: Segment) => void) => {
    const segments: string[] = [];
    let previous: string | null = null;
    for (const [i, payload] of sound.segments.entries()) {
      const segment = JSON.parse(payload) as Segment;
      if (i === at) change(segment);
      segment.predecessorSegmentHash = previous;
      segments.push(canonicalizeJcs(segment as unknown as JcsJsonValue));
      previous = sha(segments[i]!);
    }
    return { segments, head: { segmentHash: previous!, segmentCount: segments.length } };
  };
  const [first, second, third] = sound.segments as [string, string, string];

  it("is a sound record before any fault", async () => {
    const timeline = await buildReplayTimeline(input(sound), steps);
    expect(timeline.ok && [timeline.changes.length, timeline.end]).toStrictEqual([3, "complete"]);
  });

  it.each<[string, Partial<ReplayTimelineInput>, string]>([
    ["a segment that is not canonical", { segments: [first, `${second} `, third] }, "invalid_segment"],
    ["a segment changed after sealing", { segments: [first, second.replace("T10:01", "T10:03"), third] }, "chain_mismatch"],
    ["a segment left out", { segments: [first, third] }, "chain_mismatch"],
    ["segments in another order", { segments: [second, first, third] }, "chain_mismatch"],
    ["a head that is not the last segment", { head: { segmentHash: sound.hashes[1]!, segmentCount: 2 } }, "chain_mismatch"],
    ["no start document", { startDocument: null }, "document_mismatch"],
    ["another start document", { startDocument: REVISION_ZERO_JCS }, "document_mismatch"],
    ["a start that is no document", { ...resealed(0, (s) => { s.initialDocumentHash = s.events[0]!.beforeDocumentHash = sha("{}"); }), startDocument: "{}" }, "invalid_document"],
    ["a step that gives another document", resealed(1, (s) => { s.events[0]!.afterDocumentHash = s.finalDocumentHash = sha("drugi"); }), "document_mismatch"],
    ["a step that cannot be applied", resealed(1, (s) => { s.events[0]!.steps[0]!.from = s.events[0]!.steps[0]!.to = 900; }), "step_failed"],
    ["a mark that names no segment", { resolutions: { [sha("nigdje")]: {} } as ReplayTimelineInput["resolutions"] }, "invalid_segment"],
  ])("%s gives the reason and no document", async (_fault, over, reason) => {
    const timeline = await buildReplayTimeline(input(sound, over), steps);
    expect(timeline).toMatchObject({ ok: false, reason });
    for (const key of ["changes", "documentAt", "documentBefore", "blockHistory"]) expect(timeline).not.toHaveProperty(key);
  });

  it("an unknown step format gives the reason and no player", async () => {
    const changed = resealed(0, (s) => { s.captureContext.transactionFormat = "nepoznat-format"; });
    const player = await runReplay({ startDocument: jcs(start), resumeDocuments: {}, ...changed },
      undefined, () => { throw new Error("no worker"); });
    expect(player).toStrictEqual({ ok: false, reason: "unsupported_format" });
  });

  const elsewhere = server.load({ schemaVersion: 1, nodes: [{ type: "paragraph", id: A, children: [text("Drugi.")] }] } as JcsJsonValue);
  const broken = record(start, [
    { at: "10:00", events: [type(17, "X")] },
    { at: "10:01", from: elsewhere, events: [type(1, "Kasnije ")] },
  ]);
  const hash = sha(jcs(elsewhere));

  it.each<[string, Record<string, string>]>([
    ["no document to go on from", {}],
    ["a document that is not the recorded one", { [hash]: jcs(start) }],
  ])("a break with %s stops before the later text", async (_fault, resumeDocuments) => {
    const timeline = await buildReplayTimeline(input(broken, { resumeDocuments }), steps);
    if (!timeline.ok) throw new Error(timeline.reason);
    expect(timeline.end).toBe("stopped");
    expect(timeline.markers).toContainEqual({ kind: "gap", beforeIndex: 2, resumed: false });
    expect(timeline.changes).toHaveLength(1);
    expect(timeline.documentAt(1)).toStrictEqual(broken.ends[0]!.toJSON());
    expect(() => timeline.documentAt(2)).toThrow(RangeError);
    expect(JSON.stringify(timeline.pack())).not.toContain("Kasnije");
  });
});
