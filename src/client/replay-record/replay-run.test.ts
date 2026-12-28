import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { REVISION_ZERO_V5_JCS } from "@/domain/document/revision-zero";
import type { JcsJsonValue } from "@/domain/forensics/jcs";
import { GOLDEN_IDS, goldenRecord } from "./golden-records.fixture";
import { answerReplay, type ReplayWorkerMessage } from "./replay-answer";
import { replayStepsFor } from "./replay-format";
import { buildReplayPlayer, type ReplayPlayer, type ReplayRecord } from "./replay-player";
import { BLOCK_A, BLOCK_D, buildRecord, jcsOf, recordSchema, serverReplayer, sha, startNode } from "./replay-record.fixture";
import { buildRecordV3, citeAndFootnote, typeAt, V3_START_JCS } from "./replay-record-v3.fixture";
import { buildRecordV4, splitAtV4, typeAtV4, V4_START_JCS } from "./replay-record-v4.fixture";
import { REPLAY_WORKER_SILENCE_MS, runReplay, type ReplayWorker } from "./replay-run";

type Listener = (event: { data?: unknown }) => void;

/** A worker as the browser runs it: everything that crosses is copied, and answers come later. */
function worker(change: (message: ReplayWorkerMessage) => unknown = (message) => message) {
  const listeners = new Map<string, Listener>();
  const fake = { terminated: 0, said: [] as ReplayWorkerMessage[], fire: (type: string, data?: unknown) => listeners.get(type)?.({ data }) };
  const start = (): ReplayWorker => ({
    postMessage(record) {
      void answerReplay(structuredClone(record), (message) => {
        fake.said.push(message);
        fake.fire("message", structuredClone(change(message)));
      });
    },
    addEventListener: (type, listener) => void listeners.set(type, listener),
    terminate: () => void fake.terminated++,
  });
  return { fake, start };
}
const never = (): ReplayWorker => { throw new Error("no worker here"); };

const onPage = (record: ReplayRecord) => buildReplayPlayer(record, replayStepsFor(record)!);
type Played = Extract<ReplayPlayer, { ok: true }>;
const played = (player: ReplayPlayer): Played => {
  if (!player.ok) throw new Error(player.reason);
  return player;
};
const thrown = (run: () => unknown): unknown => { try { run(); } catch (error) { return error; } return "nothing"; };

/** Everything a player can be asked, in an order that also goes back. */
function expectSame(got: Played, want: Played) {
  expect([got.total, got.end, got.entries]).toEqual([want.total, want.end, want.entries]);
  // An empty record has no document at all, not even a start.
  const places = Array.from({ length: want.entries.length === 0 ? 0 : want.total + 1 }, (_, i) => i);
  expect(thrown(() => got.documentAt(0))).toEqual(thrown(() => want.documentAt(0)));
  for (const i of [...places, ...places.toReversed()]) expect(got.documentAt(i)).toEqual(want.documentAt(i));
  for (const i of places.slice(1)) expect(got.documentBefore(i)).toEqual(want.documentBefore(i));
  const ids = new Set(want.entries.flatMap((e) => (e.entry === "change" ? e.change.blockIds : [])));
  for (const id of [...ids, "no-such-block"]) expect(got.paragraphHistory(id)).toEqual(want.paragraphHistory(id));
  for (const bad of [-1, 0.5, want.total + 1]) expect(thrown(() => got.documentAt(bad))).toEqual(thrown(() => want.documentAt(bad)));
  for (const bad of [0, want.total + 1]) expect(thrown(() => got.documentBefore(bad))).toEqual(thrown(() => want.documentBefore(bad)));
}

const typed = (value: string) => ({ edit: (tr: Parameters<Parameters<typeof buildRecord>[1][0]["events"][0]["edit"]>[0]) => tr.insert(1, recordSchema.text(value)) });
/** v1 with a break: resumed from a checkpoint, or stopped where there is none. */
function broken(resumes: boolean): ReplayRecord {
  const elsewhere = serverReplayer.load({ schemaVersion: 1, nodes: [
    { type: "paragraph", id: BLOCK_A, children: [{ type: "text", text: "Drugi tekst.", marks: [] }] }, { type: "paragraph", id: BLOCK_D, children: [] },
  ] } as JcsJsonValue);
  const r = buildRecord(startNode, [
    { at: "10:00", events: [typed("jedan "), typed("dva ")] }, { at: "10:05", from: elsewhere, events: [typed("tri "), typed("četiri ")] },
  ]);
  return { startDocument: jcsOf(startNode), segments: r.segments, head: r.head, resumeDocuments: resumes ? { [sha(jcsOf(elsewhere))]: jcsOf(elsewhere) } : {} };
}
async function v3(): Promise<ReplayRecord> {
  const r = await buildRecordV3([[typeAt(1, "Uvod ")], [citeAndFootnote], [typeAt(1, "Novi ")]]);
  return { startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} };
}
/** Longer than the distance between the documents kept in full. */
async function v4(): Promise<ReplayRecord> {
  const letters = Array.from({ length: 150 }, (_, i) => typeAtV4(1, String(i % 10)));
  const r = await buildRecordV4([[typeAtV4(1, "Ogledni tekst")], [splitAtV4(8)], ...Array.from({ length: 15 }, (_, i) => letters.slice(10 * i, 10 * i + 10)), [(s) => s.tr.delete(0, s.doc.child(0).nodeSize)]]);
  return { startDocument: V4_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} };
}

const RECORDS: [string, () => Promise<ReplayRecord>][] = [
  ...GOLDEN_IDS.map((id): [string, () => Promise<ReplayRecord>] => [`golden ${id}`, async () => (await goldenRecord(id)).record]),
  ["v1 resumed after a break", async () => broken(true)], ["v1 stopped at a break", async () => broken(false)],
  ["v3 with a source", v3], ["v4 of many changes", v4],
  ["empty", async () => ({ startDocument: null, segments: [], head: null, resumeDocuments: {} })],
];

describe("a record replayed in a worker (REPRO-BRZINA-WEB, PR B)", () => {
  it.each(RECORDS)("%s: the same player as on the page", async (_, make) => {
    const record = await make();
    const { fake, start } = worker();
    const want = played(await onPage(record));
    expectSame(played(await runReplay(record, undefined, start)), want);
    // It came from the worker, which is then stopped.
    expect(fake.said.at(-1)).toMatchObject({ kind: "answer", answer: { ok: true } });
    expect(fake.terminated).toBe(1);
    expectSame(played(await runReplay(record, undefined, never)), want);
  });

  it("keeps a reported break distinct from the resumed gap in the worker answer", async () => {
    const record = broken(true);
    const receivedAt = "2026-12-24T18:30:00.000Z";
    const marked: ReplayRecord = {
      ...record,
      arrivals: Object.fromEntries(record.segments.map((text, i) => [sha(text), { receivedAt, late: i === 1 }])),
      stepsNotReceived: { [sha(record.segments[1]!)]: { statedBy: "client" } },
    };
    const { fake, start } = worker();
    const got = played(await runReplay(marked, undefined, start));
    expect(fake.said.at(-1)).toMatchObject({ kind: "answer", answer: { ok: true } });
    expectSame(got, played(await onPage(marked)));
    const changes = got.entries.flatMap(e => e.entry === "change" ? [e.change] : []);
    expect(changes.map(c => c.stepsNotReceived)).toEqual([undefined, undefined, true, undefined]);
    expect(changes.map(c => c.arrival?.late)).toEqual([false, false, true, true]);
    expect(got.entries).toContainEqual({ entry: "gap", gap: "resumed", beforeIndex: 3 });
  });

  it("refuses what the page refuses, with the same reason", async () => {
    const { record } = await goldenRecord("honest");
    const cases: ReplayRecord[] = [
      { ...record, segments: record.segments.map((text, i) => (i === 0 ? text.replace("observedEndedAt", "observedEndedAT") : text)) },
      { ...record, head: { ...record.head!, segmentHash: "0".repeat(64) } }, { ...record, startDocument: null }, { ...record, startDocument: "{}" },
      { ...record, startDocument: REVISION_ZERO_V5_JCS }, { ...record, segments: ["{}"] },
    ];
    for (const one of cases) {
      const steps = replayStepsFor(one);
      const want = steps === null ? { ok: false, reason: "unsupported_format" } : await buildReplayPlayer(one, steps);
      expect(want.ok).toBe(false);
      expect(await runReplay(one, undefined, worker().start)).toEqual(want);
      expect(await runReplay(one, undefined, never)).toEqual(want);
    }
  });

  it("says how far it is, from none to all, at most once for each hundredth", async () => {
    const r = await buildRecordV4(Array.from({ length: 250 }, () => [typeAtV4(1, "a")]));
    const record: ReplayRecord = { startDocument: V4_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {} };
    for (const start of [worker().start, never]) {
      const seen: [number, number][] = [];
      played(await runReplay(record, (done, total) => seen.push([done, total]), start));
      expect(seen[0]).toEqual([0, 250]);
      expect(seen.at(-1)).toEqual([250, 250]);
      expect(seen).toEqual(seen.toSorted((a, b) => a[0] - b[0]));
      if (start !== never) expect(seen.length).toBeLessThanOrEqual(101);
    }
  });
});

describe("a worker that does not do the work", () => {
  let record: ReplayRecord;
  let want: Played;
  beforeEach(async () => { record = await v4(); want = played(await onPage(record)); });
  afterEach(() => { vi.useRealTimers(); });

  type Answer = Extract<Extract<ReplayWorkerMessage, { kind: "answer" }>["answer"], { ok: true }>;
  const documentsOf = (change: (documents: Answer["documents"]) => object) => (answer: Answer) => ({ ...answer, documents: { ...answer.documents, ...change(answer.documents) } });
  const WRONG: [string, (answer: Answer) => unknown][] = [
    ["nothing", () => undefined], ["another shape", () => ({ ok: true })], ["an unknown refusal", () => ({ ok: false, reason: "elsewhere" })],
    ["another build's format", documentsOf(() => ({ format: 2 }))],
    ["a change left out", (answer) => ({ ...answer, changes: answer.changes.slice(1) })],
    ["a document left out", documentsOf(({ after }) => ({ after: after.slice(1) }))],
    ["a block that is not there", documentsOf(({ documents }) => ({ documents: documents.map((one, i) => (i === 3 ? [...one, 1e6] : one)) }))],
    ["a cut past the end", documentsOf(({ documents }) => ({ documents: documents.map((one, i) => (i === 3 ? [one[0], 0, 99] : one)) }))],
    ["a text left out", documentsOf(({ texts }) => ({ texts: texts.slice(1) }))],
    ["a history of nothing", documentsOf(({ history }) => ({ history: history.map(([id]) => [id, [0, 0, 0]]) }))],
  ];
  it.each(WRONG)("answers with %s: the page does it", async (_, change) => {
    const { fake, start } = worker((message) => (message.kind === "answer" ? { kind: "answer", answer: change(message.answer as Answer) } : message));
    expectSame(played(await runReplay(record, undefined, start)), want);
    expect(fake.terminated).toBe(1);
  });

  it.each(["error", "messageerror"])("fires %s: the page does it", async (type) => {
    const { fake, start } = worker(() => ({ kind: "progress", done: 0, total: 1 }));
    const running = runReplay(record, undefined, start);
    fake.fire(type);
    expectSame(played(await running), want);
    expect(fake.terminated).toBe(1);
  });

  it("falls silent: it is stopped and the page does it; each word starts the wait anew", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const listeners = new Map<string, Listener>();
    let terminated = 0;
    const silent = (): ReplayWorker => ({ postMessage: () => undefined, addEventListener: (type, l) => void listeners.set(type, l), terminate: () => void terminated++ });
    const running = runReplay(record, undefined, silent);
    vi.advanceTimersByTime(REPLAY_WORKER_SILENCE_MS - 1);
    listeners.get("message")!({ data: { kind: "progress", done: 1, total: 4 } });
    vi.advanceTimersByTime(REPLAY_WORKER_SILENCE_MS - 1);
    expect(terminated).toBe(0);
    vi.advanceTimersByTime(1);
    expect(terminated).toBe(1);
    expectSame(played(await running), want);
  });
});
