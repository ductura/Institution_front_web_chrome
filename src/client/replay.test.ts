import type { Transform } from "@tiptap/pm/transform";
import { beforeAll, describe, expect, it, vi } from "vitest";

import type { EvidenceChainHeadV2 } from "../../packages/editor-core/src/document/forensics/evidence-chain-v2";
import {
  BLOCK_A,
  buildRecord,
  jcsOf,
  RECORD_DOCUMENT_ID as DOC,
  recordSchema as schema,
  sha,
  startNode as start,
  type BuiltRecord,
} from "./replay-record/replay-record.fixture";

import {
  buildRecordV3,
  citeAndFootnote,
  typeAt as typeAtV3,
  V3_START_JCS,
  v3Start,
} from "./replay-record/replay-record-v3.fixture";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV3, createBrowserReplayStepsV4 } from "./replay-record/replay-steps";
import { buildRecordV4, splitAtV4, typeAtV4, V4_START_JCS, v4Start } from "./replay-record/replay-record-v4.fixture";
import { buildReplayTimeline } from "./replay-record/replay-timeline";
import { REVISION_ZERO_JCS, REVISION_ZERO_NODE_ID } from "@/domain/document/revision-zero";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

import {
  fetchReplayRecord,
  loadReplay,
  loadTeamReplay,
  senderLookup,
  parseReplayPage,
  REPLAY_PAGE_FORMAT,
  REPLAY_PAGE_MAX_SEGMENTS,
  REPLAY_RESTARTS,
  replayStepsFor,
  type ReplayBeginning,
} from "./replay";

// createApi names the page's own origin; the node test has none.
beforeAll(() => { vi.stubGlobal("location", { origin: "http://localhost" }); });

const typeAt = (pos: number, value: string) => ({ edit: (tr: Transform) => void tr.insert(pos, schema.text(value)) });
const recordOf = (letters: string) =>
  buildRecord(start, [...letters].map((letter, i) => ({ at: `10:${String(i).padStart(2, "0")}`, events: [typeAt(17 + i, letter)] })));

const one = recordOf("XYZ");
const other = recordOf("QRST");

/** The page of `r` from `from` with `size` segments, as the route writes it. */
function pageOf(r: BuiltRecord, from: number, size: number, resumeDocuments: Record<string, string> = {}) {
  const count = r.segments.length;
  const segments = r.segments.slice(from, from + size);
  const end = from + segments.length;
  return {
    replayFormat: REPLAY_PAGE_FORMAT,
    segmentCount: count,
    head: r.head,
    from,
    next: end < count ? end : null,
    startDocument: from === 0 && count > 0 ? jcsOf(start) : null,
    segments,
    resumeDocuments,
  };
}
const EMPTY = { replayFormat: REPLAY_PAGE_FORMAT, segmentCount: 0, head: null, from: 0, next: null, startDocument: null, segments: [], resumeDocuments: {} };

type Reply = { status: number; body?: unknown } | "offline";
/** A fetcher that answers each request with the next reply and records every body. */
function scripted(replies: Reply[]) {
  const bodies: unknown[] = [];
  const fetcher = vi.fn<typeof fetch>(async (_input, init) => {
    bodies.push(JSON.parse(String(init?.body)));
    const reply = replies.shift();
    if (reply === undefined) throw new Error("no more replies");
    if (reply === "offline") throw new TypeError("offline");
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), { status: reply.status, headers: { "content-type": "application/json" } });
  });
  return { fetcher, bodies };
}
const ok = (body: unknown): Reply => ({ status: 200, body });
const changed: Reply = { status: 409, body: { error: "record_changed" } };

describe("optional replay events from the current server", () => {
  const noEvents = { restores: {}, suggestions: {} };

  it.each([{}, { restores: {} }, { suggestions: {} }, noEvents])(
    "reads ordinary histories with absent or empty event maps: %j", async (fields) => {
      const { fetcher } = scripted([
        ok({ ...pageOf(one, 0, 2), ...fields }),
        ok({ ...pageOf(one, 2, 2), ...fields }),
      ]);
      const loaded = await loadReplay(DOC, () => true, fetcher);
      if (loaded.kind !== "ok") throw new Error(loaded.kind);
      expect(loaded.player.total).toBe(3);
      expect(loaded.player.documentAt(3)).toStrictEqual(one.ends[2].toJSON());
    },
  );

  it.each(["first-page", "empty-record"])("reads the server's canonical %s vector with empty event maps", async (name) => {
    const vector = vectors.find((item) => item.route === "evidence.replay.post" && item.name === name)!;
    const body = vector.response.body;
    expect(body).toMatchObject(noEvents);
    expect(parseReplayPage(body, 0, null)).not.toBeNull();
    expect((await fetchReplayRecord(DOC, () => true, scripted([ok(body)]).fetcher)).kind).toBe("ok");
  });

  const restore = { kind: "restore", revision: 3, restoredFromRevision: 1 };
  const suggestion = {
    kind: "accepted_suggestion", suggestionId: "00000000-0000-4000-8000-000000000001", authorRole: "teacher",
    anchor: { nodeId: BLOCK_A, quote: "X", prefix: "", suffix: "", startHint: 16, endHint: 17 },
    beforeRevision: 1,
  };
  const annotated = buildRecord(start, [
    { at: "10:00", events: [typeAt(17, "X")] },
    { at: "10:01", events: [{ source: "unattributed", edit: (tr) => void tr.replaceWith(17, 18, schema.text("Y")) }] },
    { at: "10:02", events: [typeAt(18, "Z"), { source: "unattributed", edit: (tr) => void tr.replaceWith(17, 19, schema.text("X")) }] },
  ]);
  const first = { ...pageOf(annotated, 0, 2), suggestions: { [annotated.hashes[1]!]: suggestion } };
  const later = { ...pageOf(annotated, 2, 1), restores: { [annotated.hashes[2]!]: restore } };

  it("replays both server actions on their exact transaction without changing the document, gaps or indices", async () => {
    const { fetcher } = scripted([ok(first), ok(later)]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    const { player } = loaded;
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(player.total).toBe(4);
    expect(player.documentAt(4)).toStrictEqual(player.documentAt(1));
    expect(player.documentAt(4)).toStrictEqual(annotated.ends[2]!.toJSON());
    expect(player.entries[0]).toStrictEqual({ entry: "gap", gap: "starts_later", beforeIndex: 1 });
    const changes = player.entries.flatMap((e) => e.entry === "change" ? [e.change] : []);
    const history = player.paragraphHistory(BLOCK_A).filter((e) => e.entry === "change");
    for (const rows of [changes, history]) {
      expect(rows.map((c) => c.restore ?? c.suggestion)).toStrictEqual([
        undefined, { beforeRevision: 1, authorRole: "teacher" }, undefined, { revision: 3, restoredFromRevision: 1 },
      ]);
      expect(rows.map((c) => c.source)).toEqual(["editor", "unattributed", "editor", "unattributed"]);
      expect(JSON.stringify(rows)).not.toContain(suggestion.suggestionId);
    }
  });

  it("rejects forged, conflicting and misplaced events without showing part of a history", async () => {
    const hash = annotated.hashes[2]!;
    for (const page of [
      { ...later, suggestions: { [hash]: suggestion } },
      { ...later, restores: { [annotated.hashes[0]!]: restore } },
      { ...later, restores: { [hash]: { ...restore, restoredFromRevision: 3 } } },
      { ...later, segments: [later.segments[0]!.replace('"Z"', '"W"')] },
    ]) {
      expect(await loadReplay(DOC, () => true, scripted([ok(first), ok(page)]).fetcher)).toEqual({ kind: "unavailable" });
    }
    const typing = { ...pageOf(one, 2, 2), restores: { [one.hashes[2]!]: restore } };
    expect(await loadReplay(DOC, () => true, scripted([ok(pageOf(one, 0, 2)), ok(typing)]).fetcher)).toEqual({ kind: "damaged", part: null, parts: 3 });
  });

  it("drops annotations when the record changes and the reader restarts", async () => {
    const { fetcher } = scripted([ok(first), changed, ok(pageOf(annotated, 0, 3))]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    expect(loaded.player.entries.some((e) => e.entry === "change" && e.change.suggestion !== undefined)).toBe(false);
  });

  it.each([null, [], [1], false, 1, "", { unknown: true }])("rejects malformed or nonempty maps: %j", (map) => {
    for (const key of ["restores", "suggestions"]) {
      expect(parseReplayPage({ ...pageOf(one, 0, 2), ...noEvents, [key]: map }, 0, null)).toBeNull();
    }
  });

  it("keeps integrity checks when the documented maps are empty", async () => {
    const tampered = { ...pageOf(one, 0, 3), ...noEvents,
      segments: [one.segments[0], one.segments[1].replace("\"Y\"", "\"W\""), one.segments[2]] };
    expect(await loadReplay(DOC, () => true, scripted([ok(tampered)]).fetcher)).toEqual({ kind: "damaged", part: 3, parts: 3 });
    expect(parseReplayPage({ ...pageOf(one, 0, 2), ...noEvents, unexpected: {} }, 0, null)).toBeNull();
    const wrongHead = scripted([ok({ ...pageOf(one, 0, 2), ...noEvents }), ok({ ...pageOf(other, 2, 2), ...noEvents })]);
    expect(await loadReplay(DOC, () => true, wrongHead.fetcher)).toEqual({ kind: "unavailable" });
  });
});

describe("parseReplayPage (DAN-537)", () => {
  const first = pageOf(one, 0, 2);
  const second = pageOf(one, 2, 2);
  const pin = one.head as EvidenceChainHeadV2;

  it("takes a first page, a later page pinned to the head, and the empty record", () => {
    expect(parseReplayPage(first, 0, null)).toMatchObject({ from: 0, next: 2, segments: one.segments.slice(0, 2) });
    expect(parseReplayPage(second, 2, pin)).toMatchObject({ from: 2, next: null, startDocument: null });
    expect(parseReplayPage(EMPTY, 0, null)).toMatchObject({ segmentCount: 0, head: null, segments: [] });
  });

  const rejected: [string, unknown, number, EvidenceChainHeadV2 | null][] = [
    ["not an object", [first], 0, null],
    ["an unknown field", { ...first, minute: 3 }, 0, null],
    ["a missing field", Object.fromEntries(Object.entries(first).filter(([key]) => key !== "resumeDocuments")), 0, null],
    ["another format", { ...first, replayFormat: "ductus-evidence-replay-v2" }, 0, null],
    ["another start than asked", first, 1, null],
    ["a count that is no whole number", { ...first, segmentCount: 3.5 }, 0, null],
    ["a negative count", { ...EMPTY, segmentCount: -1 }, 0, null],
    ["a head whose count is not the page's", { ...first, segmentCount: 4, next: 2 }, 0, null],
    ["a head with an extra field", { ...first, head: { ...pin, at: "x" } }, 0, null],
    ["a head hash that is not hex", { ...first, head: { ...pin, segmentHash: pin.segmentHash.toUpperCase() } }, 0, null],
    ["no head for a record with segments", { ...first, head: null }, 0, null],
    ["a head for the empty record", { ...EMPTY, head: pin }, 0, null],
    ["a later page with another head than the pin", pageOf(other, 2, 2), 2, pin],
    ["a later page with no head", { ...second, head: null, segmentCount: 0 }, 2, pin],
    ["a segment that is not text", { ...first, segments: [one.segments[0], 7] }, 0, null],
    ["more segments than a page holds", { ...first, segments: Array(REPLAY_PAGE_MAX_SEGMENTS + 1).fill("x"), next: REPLAY_PAGE_MAX_SEGMENTS + 1, segmentCount: 300, head: { ...pin, segmentCount: 300 } }, 0, null],
    ["segments past the count", { ...first, segments: [...one.segments, "x"], next: null }, 0, null],
    ["no segments on a page of a non-empty record", { ...first, segments: [], next: 0 }, 0, null],
    ["a next that is not the end of the page", { ...first, next: 3 }, 0, null],
    ["a next on the last page", { ...second, next: 3 }, 2, pin],
    ["no start document on the first page", { ...first, startDocument: null }, 0, null],
    ["a start document on a later page", { ...second, startDocument: jcsOf(start) }, 2, pin],
    ["a resume document under a key that is no hash", { ...first, resumeDocuments: { abc: "{}" } }, 0, null],
    ["a resume document that is not text", { ...first, resumeDocuments: { [sha("x")]: 1 } }, 0, null],
    ["an empty record that goes on", { ...EMPTY, next: 1 }, 0, null],
    ["an empty record with a start document", { ...EMPTY, startDocument: "{}" }, 0, null],
    ["an empty record with a resume document", { ...EMPTY, resumeDocuments: { [sha("x")]: "{}" } }, 0, null],
  ];
  it.each(rejected)("rejects %s", (_name, value, from, pinned) => {
    expect(parseReplayPage(value, from, pinned)).toBeNull();
  });
});

describe("new server replay annotations", () => {
  const page = pageOf(one, 0, 3);
  const restore = { kind: "restore", revision: 3, restoredFromRevision: 1 };
  const suggestion = {
    kind: "accepted_suggestion", suggestionId: "12345678-1234-1234-1234-123456789abc", authorRole: "teacher",
    beforeRevision: 1, anchor: { nodeId: "a", prefix: "", suffix: "", quote: "x", startHint: 0, endHint: 1 },
  };
  it("reads empty or populated maps without changing the signed bytes", async () => {
    const read = (fields: object) => fetchReplayRecord(DOC, () => true, scripted([ok({ ...page, ...fields })]).fetcher);
    expect(await read({ restores: {}, suggestions: {} })).toStrictEqual(await read({}));
    const marks = { restores: { [one.hashes[2]]: restore }, suggestions: { [one.hashes[1]]: suggestion } };
    expect(await read(marks)).toMatchObject({ kind: "ok", record: { ...marks, segments: one.segments } });
    expect(await read({ restores: { ["d".repeat(64)]: restore } })).toEqual({ kind: "unavailable" });
    expect(await read({ suggestions: { ["d".repeat(64)]: suggestion } })).toEqual({ kind: "unavailable" });
  });
  it("refuses malformed annotations and unrelated properties", () => {
    for (const fields of [
      { restores: null }, { suggestions: [] }, { restores: { bad: restore } }, { unexpected: {} },
      { restores: { [one.hashes[0]]: { ...restore, restoredFromRevision: 3 } } },
      { suggestions: { [one.hashes[1]]: { ...suggestion, authorRole: "student" } } },
      { suggestions: { [one.hashes[1]]: { ...suggestion, anchor: { ...suggestion.anchor, extra: true } } } },
    ]) expect(parseReplayPage({ ...page, ...fields }, 0, null)).toBeNull();
  });
  it("preserves marks across pages and rejects a mark supplied on another segment's page", async () => {
    const first = { ...pageOf(one, 0, 2), restores: { [one.hashes[0]]: restore } };
    const later = { ...pageOf(one, 2, 2), suggestions: { [one.hashes[2]]: suggestion } };
    const read = await fetchReplayRecord(DOC, () => true, scripted([ok(first), ok(later)]).fetcher);
    expect(read).toMatchObject({ kind: "ok", record: {
      restores: first.restores, suggestions: later.suggestions, segments: one.segments,
    } });

    const misplaced = { ...later, suggestions: { [one.hashes[0]]: suggestion } };
    expect(await fetchReplayRecord(DOC, () => true, scripted([ok(first), ok(misplaced)]).fetcher))
      .toEqual({ kind: "unavailable" });
  });
});

describe("fetchReplayRecord (DAN-537)", () => {
  it("pins a submitted version on the first page, including after a restart", async () => {
    const expected = one.head!.segmentHash;
    const newer = scripted([ok(pageOf(other, 0, 1))]);
    expect(await fetchReplayRecord(DOC, () => true, newer.fetcher, expected)).toEqual({ kind: "unavailable" });
    expect(newer.bodies).toEqual([{ documentId: DOC, from: 0 }]);
    const restart = scripted([ok(pageOf(one, 0, 1)), changed, ok(pageOf(other, 0, 1))]);
    expect(await fetchReplayRecord(DOC, () => true, restart.fetcher, expected)).toEqual({ kind: "unavailable" });
    expect(restart.bodies).toHaveLength(3);
    const same = scripted([ok(pageOf(one, 0, 3))]);
    expect((await fetchReplayRecord(DOC, () => true, same.fetcher, expected)).kind).toBe("ok");
  });

  it("joins the pages of one record, and every page after the first names the pinned head", async () => {
    const { fetcher, bodies } = scripted([ok(pageOf(one, 0, 1)), ok(pageOf(one, 1, 1)), ok(pageOf(one, 2, 1))]);
    const read = await fetchReplayRecord(DOC, () => true, fetcher);
    expect(read).toStrictEqual({ kind: "ok", record: { startDocument: jcsOf(start), segments: one.segments, head: one.head, resumeDocuments: {} }, sessions: [] });
    expect(bodies).toStrictEqual([
      { documentId: DOC, from: 0 },
      { documentId: DOC, from: 1, head: one.head },
      { documentId: DOC, from: 2, head: one.head },
    ]);
    const init = fetcher.mock.calls[0][1];
    expect([String(fetcher.mock.calls[0][0]), init?.method, init?.credentials, init?.cache])
      .toStrictEqual(["http://localhost/api/v1/evidence/replay", "POST", "same-origin", "no-store"]);
    expect((init?.headers as Record<string, string>)["ductus-protocol"]).toBe("1");
  });

  it("reads the empty record in one request", async () => {
    const { fetcher } = scripted([ok(EMPTY)]);
    expect(await fetchReplayRecord(DOC, () => true, fetcher)).toStrictEqual({
      kind: "ok",
      record: { startDocument: null, segments: [], head: null, resumeDocuments: {} },
      sessions: [],
    });
  });

  it.each([
    [401, { kind: "signedOut" }],
    [404, { kind: "notFound" }],
    // R-203: the server cannot answer now; that says nothing of the record.
    [503, { kind: "unavailable", cause: "later" }],
    [500, { kind: "unavailable", cause: "later" }],
    [429, { kind: "unavailable", cause: "later" }],
    [204, { kind: "unavailable" }],
  ] as const)("maps HTTP %i to %o", async (status, outcome) => {
    // A 204 has no body, or the stand-in itself would fail and read as a lost connection.
    const { fetcher } = scripted([status === 204 ? { status } : { status, body: { error: "x" } }]);
    expect(await fetchReplayRecord(DOC, () => true, fetcher)).toStrictEqual(outcome);
  });

  it("is unavailable when the network fails, which it names, or the body is not UTF-8 JSON", async () => {
    expect(await fetchReplayRecord(DOC, () => true, scripted(["offline"]).fetcher)).toStrictEqual({ kind: "unavailable", cause: "offline" });
    const bytes = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([0x7b, 0xff, 0x7d]), { status: 200 }));
    expect(await fetchReplayRecord(DOC, () => true, bytes)).toStrictEqual({ kind: "unavailable" });
  });

  it("sends nothing once the session has ended, also between pages", async () => {
    const { fetcher } = scripted([ok(pageOf(one, 0, 1))]);
    expect(await fetchReplayRecord(DOC, () => false, fetcher)).toStrictEqual({ kind: "signedOut" });
    expect(fetcher).not.toHaveBeenCalled();
    let left = 1;
    expect(await fetchReplayRecord(DOC, () => left-- > 0, fetcher)).toStrictEqual({ kind: "signedOut" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("after a 409 on the second page starts again and shows only the new record", async () => {
    const { fetcher, bodies } = scripted([ok(pageOf(one, 0, 2)), changed, ok(pageOf(other, 0, 3)), ok(pageOf(other, 3, 3))]);
    const read = await fetchReplayRecord(DOC, () => true, fetcher);
    expect(read).toStrictEqual({ kind: "ok", record: { startDocument: jcsOf(start), segments: other.segments, head: other.head, resumeDocuments: {} }, sessions: [] });
    // The fresh reading asks without a head, then pins the new one.
    expect(bodies.slice(2)).toStrictEqual([{ documentId: DOC, from: 0 }, { documentId: DOC, from: 3, head: other.head }]);
    if (read.kind === "ok") for (const segment of one.segments) expect(read.record.segments).not.toContain(segment);
  });

  it(`is unavailable after ${REPLAY_RESTARTS + 1} readings that each end in a 409`, async () => {
    const replies: Reply[] = [];
    for (let i = 0; i <= REPLAY_RESTARTS; i++) replies.push(ok(pageOf(one, 0, 1)), changed);
    const { fetcher } = scripted(replies);
    expect(await fetchReplayRecord(DOC, () => true, fetcher)).toStrictEqual({ kind: "unavailable" });
    expect(fetcher).toHaveBeenCalledTimes(2 * (REPLAY_RESTARTS + 1));
  });

  it("rejects a 200 page whose head is not the pinned one, and never joins two records", async () => {
    const { fetcher } = scripted([ok(pageOf(one, 0, 2)), ok({ ...pageOf(other, 2, 2), next: null, segmentCount: 4 })]);
    expect(await fetchReplayRecord(DOC, () => true, fetcher)).toStrictEqual({ kind: "unavailable" });
  });

  it("joins the resume documents of the pages, and refuses two texts for one hash", async () => {
    const hash = sha("{\"a\":1}");
    const same = scripted([ok(pageOf(one, 0, 2, { [hash]: "{\"a\":1}" })), ok(pageOf(one, 2, 1, { [hash]: "{\"a\":1}" }))]);
    const joined = await fetchReplayRecord(DOC, () => true, same.fetcher);
    expect(joined.kind === "ok" && joined.record.resumeDocuments).toStrictEqual({ [hash]: "{\"a\":1}" });

    const clash = scripted([ok(pageOf(one, 0, 2, { [hash]: "{\"a\":1}" })), ok(pageOf(one, 2, 1, { [hash]: "{\"a\":2}" }))]);
    expect(await fetchReplayRecord(DOC, () => true, clash.fetcher)).toStrictEqual({ kind: "unavailable" });
  });
});

describe("resolutions of the replay pages (KR-V4-RESOLUTION, F4-EDI-R05-SRV)", () => {
  const keep = (conflictBaseRevision: number) => ({ kind: "keep_local", conflictBaseRevision });
  const marked = (from: number, size: number, resolutions: unknown) => ({ ...pageOf(one, from, size), resolutions });
  const pin = one.head as EvidenceChainHeadV2;

  it("takes a page with marks for its own segments, and one with none (API 1.193.0)", () => {
    expect(parseReplayPage(marked(0, 2, {}), 0, null)).toMatchObject({ resolutions: {} });
    expect(parseReplayPage(marked(0, 2, { [one.hashes[1]]: keep(0) }), 0, null)).toMatchObject({
      resolutions: { [one.hashes[1]]: { kind: "keep_local", conflictBaseRevision: 0 } },
    });
    expect(parseReplayPage({ ...EMPTY, resolutions: {} }, 0, null)).toMatchObject({ segmentCount: 0, resolutions: {} });
    // An older server sends no field: the page has no marks.
    expect(parseReplayPage(pageOf(one, 0, 2), 0, null)).toMatchObject({ resolutions: {} });
  });

  const rejected: [string, unknown][] = [
    ["resolutions that are not an object", marked(0, 2, [keep(0)])],
    ["a mark under a key that is no hash", marked(0, 2, { abc: keep(0) })],
    ["a mark under an upper-case hash", marked(0, 2, { [one.hashes[0].toUpperCase()]: keep(0) })],
    ["a mark of another kind", marked(0, 2, { [one.hashes[0]]: { kind: "keep_server", conflictBaseRevision: 0 } })],
    ["a mark with an extra field", marked(0, 2, { [one.hashes[0]]: { ...keep(0), device: "x" } })],
    ["a mark with no revision", marked(0, 2, { [one.hashes[0]]: { kind: "keep_local" } })],
    ["a mark with a negative revision", marked(0, 2, { [one.hashes[0]]: keep(-1) })],
    ["a mark with a revision that is no whole number", marked(0, 2, { [one.hashes[0]]: keep(1.5) })],
    ["a mark on the empty record", { ...EMPTY, resolutions: { [one.hashes[0]]: keep(0) } }],
    ["more marks than segments", marked(0, 1, { [one.hashes[0]]: keep(0), [one.hashes[1]]: keep(0) })],
  ];
  it.each(rejected)("rejects %s", (_name, value) => {
    expect(parseReplayPage(value, 0, null)).toBeNull();
  });

  it("joins the marks of the pages into the record", async () => {
    const { fetcher } = scripted([ok(marked(0, 2, { [one.hashes[1]]: keep(0) })), ok({ ...marked(2, 1, { [one.hashes[2]]: keep(1) }) })]);
    const read = await fetchReplayRecord(DOC, () => true, fetcher);
    expect(read).toStrictEqual({ kind: "ok", record: {
      startDocument: jcsOf(start), segments: one.segments, head: pin, resumeDocuments: {},
      resolutions: { [one.hashes[1]]: { kind: "keep_local", conflictBaseRevision: 0 }, [one.hashes[2]]: { kind: "keep_local", conflictBaseRevision: 1 } },
    }, sessions: [] });
    // Pages with no marks give the record of before, with no field.
    const none = await fetchReplayRecord(DOC, () => true, scripted([ok(marked(0, 3, {}))]).fetcher);
    expect(none).toStrictEqual({ kind: "ok", record: { startDocument: jcsOf(start), segments: one.segments, head: pin, resumeDocuments: {} }, sessions: [] });
  });

  it("is unavailable for a mark of a segment that is not on its page, or a mark sent twice", async () => {
    // The hash of segment 3 on the page of segments 1 and 2.
    const elsewhere = scripted([ok(marked(0, 2, { [one.hashes[2]]: keep(0) }))]);
    expect(await fetchReplayRecord(DOC, () => true, elsewhere.fetcher)).toStrictEqual({ kind: "unavailable" });
    // A hash of no segment of the record.
    const unknown = scripted([ok(marked(0, 3, { [sha("drugi segment")]: keep(0) }))]);
    expect(await fetchReplayRecord(DOC, () => true, unknown.fetcher)).toStrictEqual({ kind: "unavailable" });
    // A later page repeating a mark of an earlier one names a segment not on it.
    const repeated = scripted([ok(marked(0, 2, { [one.hashes[1]]: keep(0) })), ok(marked(2, 1, { [one.hashes[1]]: keep(0) }))]);
    expect(await fetchReplayRecord(DOC, () => true, repeated.fetcher)).toStrictEqual({ kind: "unavailable" });
  });

  it("replays a record with a mark and shows it on the first change of its segment, for every viewer alike", async () => {
    const { fetcher } = scripted([ok(marked(0, 3, { [one.hashes[1]]: keep(0) }))]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    const changes = loaded.player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []));
    expect(changes.map((c) => c.resolution ?? null)).toStrictEqual([null, { conflictBaseRevision: 0 }, null]);
    expect(loaded.player.documentAt(3)).toStrictEqual(one.ends[2].toJSON());
  });
});

describe("sessions of the replay pages (REPRO-SESIJE-WEB, API 1.256.0)", () => {
  const MIN = "2026-10-14T09:00:00.000Z";
  const session = (number: number, firstIndex: number, lastIndex: number, startedAt = MIN, endedAt = "2026-10-14T09:41:00.000Z") =>
    ({ number, firstIndex, lastIndex, startedAt, endedAt });
  const withSessions = (sessions: unknown, from = 0, size = 3) => ({ ...pageOf(one, from, size), sessions });
  const both = [session(1, 0, 1), session(2, 2, 2, "2026-10-15T08:02:00.000Z", "2026-10-15T08:02:00.000Z")];

  it("takes the sessions of the first page, and none from an older server", () => {
    expect(parseReplayPage(withSessions(both), 0, null)?.sessions).toEqual(both);
    expect(parseReplayPage(pageOf(one, 0, 3), 0, null)?.sessions).toEqual([]);
    expect(parseReplayPage({ ...EMPTY, sessions: [] }, 0, null)).toMatchObject({ segmentCount: 0, sessions: [] });
  });

  // The sessions only help to move in the player: a list that is not well formed is dropped, the record is still read.
  const dropped: [string, unknown][] = [
    ["a first session that does not start at segment 0", [session(1, 1, 2)]],
    ["a gap between two sessions", [session(1, 0, 0), session(2, 2, 2)]],
    ["sessions that do not reach the last segment", [session(1, 0, 1)]],
    ["a session numbered out of order", [session(2, 0, 2)]],
    ["a last index before the first", [session(1, 0, 2), { ...session(2, 3, 3) }]],
    ["a time with seconds", [session(1, 0, 2, "2026-10-14T09:00:30.000Z")]],
    ["a time in another shape", [session(1, 0, 2, "14. 10. 2026.")]],
    ["an end before the start", [session(1, 0, 2, "2026-10-14T09:41:00.000Z", MIN)]],
    ["an extra field", [{ ...session(1, 0, 2), sessionId: "abc" }]],
    ["sessions that are no list", { number: 1 }],
  ];
  it.each(dropped)("drops %s", (_name, sessions) => {
    expect(parseReplayPage(withSessions(sessions), 0, null)?.sessions).toEqual([]);
  });

  it("has none on a later page, even when it names some", () => {
    expect(parseReplayPage({ ...withSessions(both, 2, 1) }, 2, one.head as EvidenceChainHeadV2)?.sessions).toEqual([]);
  });

  it("reads the sessions of the first page into the record, and into the replay", async () => {
    const { fetcher } = scripted([ok(withSessions(both, 0, 2)), ok(pageOf(one, 2, 2))]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    expect(loaded.sessions).toEqual(both);
    expect(loaded.player.entries.flatMap((e) => (e.entry === "change" ? [e.change.segment] : []))).toEqual([0, 1, 2]);
  });
});

describe("loadReplay (DAN-537)", () => {
  it("replays a record read over pages, with no input about who looks", async () => {
    const { fetcher } = scripted([ok(pageOf(one, 0, 2)), ok(pageOf(one, 2, 2))]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    expect(loaded.player.total).toBe(3);
    expect(loaded.player.documentAt(3)).toStrictEqual(one.ends[2].toJSON());
    expect(loadReplay.length).toBe(1);
  });

  it("is unavailable, never partly shown, when the record fails a check", async () => {
    const tampered = { ...pageOf(one, 0, 3), segments: [one.segments[0], one.segments[1].replace("\"Y\"", "\"W\""), one.segments[2]] };
    expect(await loadReplay(DOC, () => true, scripted([ok(tampered)]).fetcher)).toStrictEqual({ kind: "damaged", part: 3, parts: 3 });
  });

  it("passes signed out and not found through", async () => {
    expect(await loadReplay(DOC, () => true, scripted([{ status: 401 }]).fetcher)).toStrictEqual({ kind: "signedOut" });
    expect(await loadReplay(DOC, () => true, scripted([{ status: 404 }]).fetcher)).toStrictEqual({ kind: "notFound" });
  });
});

describe("the text of the first page while the rest is read (ARH-R1)", () => {
  /** Reads with every reply after the first page held until the first page has been judged. */
  async function read(replies: Reply[], options: { current?: () => boolean; expected?: string } = {}) {
    const seen: (ReplayBeginning | null)[] = [];
    const { fetcher } = scripted(replies);
    const settled = () => new Promise((resolve) => setTimeout(resolve, 60));
    const held = vi.fn<typeof fetch>(async (input, init) => {
      if (held.mock.calls.length > 1) await settled();
      return fetcher(input, init);
    });
    const outcome = await fetchReplayRecord(DOC, options.current, held, options.expected, (beginning) => { seen.push(beginning); });
    const atAnswer = seen.length;
    await settled();
    // Nothing is shown after the answer.
    expect(seen).toHaveLength(atAnswer);
    return { outcome, seen };
  }
  const tamper = (page: ReturnType<typeof pageOf>, from: string, to: string) =>
    ({ ...page, segments: page.segments.map((segment) => segment.replace(from, to)) });

  it("gives the text at the end of the first page, once, and only as a text", async () => {
    const { outcome, seen } = await read([ok(pageOf(one, 0, 1)), ok(pageOf(one, 1, 1)), ok(pageOf(one, 2, 1))]);
    expect(seen).toStrictEqual([{ document: one.ends[0].toJSON() }]);
    expect(outcome.kind).toBe("ok");
  });

  it("gives nothing for a record of one page: the checked answer comes at once", async () => {
    expect((await read([ok(pageOf(one, 0, 3))])).seen).toStrictEqual([]);
    expect((await read([ok(EMPTY)])).seen).toStrictEqual([]);
  });

  it("gives nothing of a first page that fails a check, and the record is refused", async () => {
    const seen: (ReplayBeginning | null)[] = [];
    const { fetcher } = scripted([ok(tamper(pageOf(one, 0, 2), "\"X\"", "\"W\"")), ok(pageOf(one, 2, 1))]);
    expect(await loadReplay(DOC, () => true, fetcher, (beginning) => { seen.push(beginning); })).toStrictEqual({ kind: "damaged", part: 2, parts: 3 });
    expect(seen).toStrictEqual([]);
  });

  it("a fault on a later page still refuses the whole record, though the first page was in order", async () => {
    const { fetcher } = scripted([ok(pageOf(one, 0, 1)), ok(tamper(pageOf(one, 1, 2), "\"Z\"", "\"W\""))]);
    expect(await loadReplay(DOC, () => true, fetcher, () => undefined)).toStrictEqual({ kind: "damaged", part: null, parts: 3 });
  });

  it("a missing later page refuses the record, and nothing of it is shown afterwards", async () => {
    expect((await read([ok(pageOf(one, 0, 1)), "offline"])).outcome).toStrictEqual({ kind: "unavailable", cause: "offline" });
    expect((await read([ok(pageOf(one, 0, 1)), { status: 401 }])).outcome).toStrictEqual({ kind: "signedOut" });
  });

  it("is withdrawn when the record changes, and the new reading gives its own", async () => {
    const { outcome, seen } = await read([ok(pageOf(one, 0, 1)), changed, ok(pageOf(other, 0, 2)), ok(pageOf(other, 2, 2))]);
    expect(seen).toStrictEqual([{ document: one.ends[0].toJSON() }, null, { document: other.ends[1].toJSON() }]);
    expect(outcome.kind).toBe("ok");
  });

  it("gives nothing of a record that is not the submitted one", async () => {
    const { outcome, seen } = await read([ok(pageOf(other, 0, 1))], { expected: one.head!.segmentHash });
    expect({ outcome, seen }).toStrictEqual({ outcome: { kind: "unavailable" }, seen: [] });
  });

  it("gives nothing once the session has ended", async () => {
    let left = 1;
    const { outcome, seen } = await read([ok(pageOf(one, 0, 1))], { current: () => left-- > 0 });
    expect({ outcome, seen }).toStrictEqual({ outcome: { kind: "signedOut" }, seen: [] });
  });
});

describe("replay of a work of document v3 (INT-23)", () => {
  type V3Record = Awaited<ReturnType<typeof buildRecordV3>>;
  // Sources, a citation and a footnote, then text typed after them, in two segments.
  let v3: V3Record;
  beforeAll(async () => {
    v3 = await buildRecordV3([[citeAndFootnote, typeAtV3(3, " Sintetična")], [typeAtV3(14, " rečenica.")]]);
  });

  /** The page of the v3 record from `from` with `size` segments, as the route writes it. */
  function pageV3(r: V3Record, from: number, size: number, startDocument = V3_START_JCS) {
    const segments = r.segments.slice(from, from + size);
    const end = from + segments.length;
    return {
      replayFormat: REPLAY_PAGE_FORMAT,
      segmentCount: r.segments.length,
      head: r.head,
      from,
      next: end < r.segments.length ? end : null,
      startDocument: from === 0 ? startDocument : null,
      segments,
      resumeDocuments: {},
    };
  }
  const recordV3 = (r: V3Record, startDocument = V3_START_JCS) =>
    ({ startDocument, segments: r.segments, head: r.head, resumeDocuments: {}, sessionBreakAboveMinutes: 30 });

  it("the record is written in ductus-edit-steps-v3 from the v3 revision 0", () => {
    const first = JSON.parse(v3.segments[0]!) as { captureContext: { transactionFormat: string } };
    expect(first.captureContext.transactionFormat).toBe("ductus-edit-steps-v3");
    expect(v3.segments).toHaveLength(2);
  });

  it("goes through the whole timeline: every step, no gap, the document of every event's hash", async () => {
    const timeline = await buildReplayTimeline(recordV3(v3), createBrowserReplayStepsV3());
    if (!timeline.ok) throw new Error(timeline.reason);
    expect(timeline.end).toBe("complete");
    // The record starts at the v3 revision 0 with event 1: nothing before it is missing.
    expect(timeline.markers.filter((marker) => marker.kind === "gap")).toStrictEqual([]);
    expect(timeline.changes.map((change) => change.kind)).toStrictEqual(["structure", "insert", "insert", "insert", "insert"]);
    expect(timeline.changes.map((change) => change.index)).toStrictEqual([1, 2, 3, 4, 5]);
    expect(timeline.documentAt(0)).toStrictEqual(v3Start.toJSON());
    expect(timeline.documentAt(timeline.changes.length)).toStrictEqual(v3.ends[1]!.toJSON());
    const history = timeline.blockHistory(REVISION_ZERO_NODE_ID);
    expect(history.at(-1)).toMatchObject({ after: " Sintetična rečenica.", inserted: " rečenica." });
  });

  it("loadReplay reads the v3 record over pages and replays it with the v3 replayer", async () => {
    const { fetcher } = scripted([ok(pageV3(v3, 0, 1)), ok(pageV3(v3, 1, 1))]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    expect(loaded.player.end).toBe("complete");
    expect(loaded.player.total).toBe(5);
    expect(loaded.player.entries.some((entry) => entry.entry === "gap")).toBe(false);
    expect(loaded.player.documentAt(5)).toStrictEqual(v3.ends[1]!.toJSON());
    expect(loaded.player.paragraphHistory(REVISION_ZERO_NODE_ID).at(-1)).toMatchObject({ entry: "change", index: 5 });
  });

  it("picks the replayer by the step format of the first segment", () => {
    expect(replayStepsFor({ segments: v3.segments })?.transactionFormat).toBe("ductus-edit-steps-v3");
    expect(replayStepsFor({ segments: one.segments })?.transactionFormat).toBe("ductus-edit-steps-v1");
    // The empty record is read as before.
    expect(replayStepsFor({ segments: [] })?.transactionFormat).toBe("ductus-edit-steps-v1");
  });

  it("knows no other step format: unknown, missing or unreadable is no replayer", () => {
    const other = (format: unknown) => {
      const segment = JSON.parse(v3.segments[0]!) as { captureContext: Record<string, unknown> };
      segment.captureContext.transactionFormat = format;
      return JSON.stringify(segment);
    };
    // ED-OGL-POPISI: v5 is read now (the v5 replayer); v6 is the next unknown format.
    expect(replayStepsFor({ segments: [other("ductus-edit-steps-v5")] })?.transactionFormat).toBe("ductus-edit-steps-v5");
    for (const format of ["ductus-edit-steps-v2", "ductus-edit-steps-v6", "ductus-edit-steps-v9", "", 3, null]) {
      expect(replayStepsFor({ segments: [other(format)] })).toBeNull();
    }
    expect(replayStepsFor({ segments: ["{"] })).toBeNull();
    expect(replayStepsFor({ segments: ["[]"] })).toBeNull();
    expect(replayStepsFor({ segments: [JSON.stringify({ captureContext: null })] })).toBeNull();
  });

  it("is unavailable for a record of an unknown step format, even with a whole chain", async () => {
    const segment = JSON.parse(v3.segments[0]!) as { captureContext: Record<string, unknown> };
    segment.captureContext.transactionFormat = "ductus-edit-steps-v9";
    const text = JSON.stringify(segment);
    const page = { ...pageV3(v3, 0, 1), segmentCount: 1, next: null, segments: [text], head: { segmentHash: sha(text), segmentCount: 1 } };
    expect(await loadReplay(DOC, () => true, scripted([ok(page)]).fetcher)).toStrictEqual({ kind: "unavailable" });
  });

  it("stays fail-closed: a changed v3 segment, or a start document of another schema", async () => {
    const tampered = { ...pageV3(v3, 0, 2), segments: [v3.segments[0], v3.segments[1]!.replace("rečenica", "recenica")] };
    expect(await loadReplay(DOC, () => true, scripted([ok(tampered)]).fetcher)).toStrictEqual({ kind: "damaged", part: null, parts: 2 });
    const v1Start = pageV3(v3, 0, 2, REVISION_ZERO_JCS);
    expect(await loadReplay(DOC, () => true, scripted([ok(v1Start)]).fetcher)).toStrictEqual({ kind: "damaged", part: 1, parts: 2 });
    expect(await buildReplayTimeline(recordV3(v3, REVISION_ZERO_JCS), createBrowserReplayStepsV3()))
      .toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
    // The v3 revision 0 under the wrong hash is no start either.
    expect(await buildReplayTimeline(recordV3(v3, V3_START_JCS.replace("[]}", "[] }")), createBrowserReplayStepsV3()))
      .toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
  });

  it("each replayer refuses the other's format: v3 is never read as v1, nor v1 as v3", async () => {
    // Each segment is checked against the replayer's own format, so it is no segment of the other.
    expect(await buildReplayTimeline(recordV3(v3), createBrowserReplayStepsV1()))
      .toStrictEqual({ ok: false, reason: "invalid_segment", segment: 0 });
    const v1 = { startDocument: jcsOf(start), segments: one.segments, head: one.head, resumeDocuments: {}, sessionBreakAboveMinutes: 30 };
    expect(await buildReplayTimeline(v1, createBrowserReplayStepsV3())).toStrictEqual({ ok: false, reason: "invalid_segment", segment: 0 });
  });
});

describe("replay of a work of document v4 (the new editor)", () => {
  type V4Record = Awaited<ReturnType<typeof buildRecordV4>>;
  // Text typed, a second paragraph, then more text, in two segments: what the new editor records.
  let v4: V4Record;
  beforeAll(async () => {
    v4 = await buildRecordV4([[typeAtV4(1, "Sintetična"), typeAtV4(11, " rečenica.")], [splitAtV4(21), typeAtV4(23, "Drugi odlomak.")]]);
  });

  function pageV4(r: V4Record, from: number, size: number, startDocument = V4_START_JCS) {
    const segments = r.segments.slice(from, from + size);
    const end = from + segments.length;
    return {
      replayFormat: REPLAY_PAGE_FORMAT,
      segmentCount: r.segments.length,
      head: r.head,
      from,
      next: end < r.segments.length ? end : null,
      startDocument: from === 0 ? startDocument : null,
      segments,
      resumeDocuments: {},
    };
  }
  const recordV4 = (r: V4Record, startDocument = V4_START_JCS) =>
    ({ startDocument, segments: r.segments, head: r.head, resumeDocuments: {}, sessionBreakAboveMinutes: 30 });

  it("retains v4 session boundaries and paragraph provenance when a teacher suggestion was accepted", async () => {
    const sessions = [{ number: 1, firstIndex: 0, lastIndex: 1, startedAt: "2026-10-20T10:00:00.000Z", endedAt: "2026-10-20T10:01:00.000Z" }];
    const suggestions = { [v4.hashes[0]!]: {
      kind: "accepted_suggestion", authorRole: "teacher", suggestionId: "00000000-0000-4000-8000-000000000001", beforeRevision: 0,
      anchor: { nodeId: REVISION_ZERO_NODE_ID, quote: "Sintetična", prefix: "", suffix: "", startHint: 0, endHint: 10 },
    } };
    const { fetcher } = scripted([ok({ ...pageV4(v4, 0, 1), suggestions, sessions }), ok(pageV4(v4, 1, 1))]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    expect(loaded.sessions).toEqual(sessions);
    expect(loaded.player.entries[0]).toMatchObject({ change: { segment: 0, suggestion: { authorRole: "teacher", beforeRevision: 0 } } });
    expect(loaded.player.entries[1]).toMatchObject({ change: { segment: 0, suggestion: { authorRole: "teacher", beforeRevision: 0 } } });
    expect(loaded.player.documentAt(loaded.player.total)).toStrictEqual(v4.ends[1]!.toJSON());
  });

  it("the record is written in ductus-edit-steps-v4 from the v4 revision 0", () => {
    const first = JSON.parse(v4.segments[0]!) as { captureContext: { transactionFormat: string } };
    expect(first.captureContext.transactionFormat).toBe("ductus-edit-steps-v4");
    expect(v4.segments).toHaveLength(2);
  });

  it("picks the v4 replayer by the step format of the first segment", () => {
    expect(replayStepsFor({ segments: v4.segments })?.transactionFormat).toBe("ductus-edit-steps-v4");
  });

  it("goes through the whole timeline from the v4 revision 0: every step, no gap", async () => {
    const timeline = await buildReplayTimeline(recordV4(v4), createBrowserReplayStepsV4());
    if (!timeline.ok) throw new Error(timeline.reason);
    expect(timeline.end).toBe("complete");
    expect(timeline.markers.filter((marker) => marker.kind === "gap")).toStrictEqual([]);
    expect(timeline.documentAt(0)).toStrictEqual(v4Start.toJSON());
    expect(timeline.documentAt(timeline.changes.length)).toStrictEqual(v4.ends[1]!.toJSON());
    expect(timeline.blockHistory(REVISION_ZERO_NODE_ID).at(-1)).toMatchObject({ after: "Sintetična rečenica." });
  });

  it("loadReplay reads the v4 record over pages and replays it with the v4 replayer", async () => {
    const { fetcher } = scripted([ok(pageV4(v4, 0, 1)), ok(pageV4(v4, 1, 1))]);
    const loaded = await loadReplay(DOC, () => true, fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    expect(loaded.player.end).toBe("complete");
    expect(loaded.player.entries.some((entry) => entry.entry === "gap")).toBe(false);
    expect(loaded.player.documentAt(loaded.player.total)).toStrictEqual(v4.ends[1]!.toJSON());
  });

  it("stays fail-closed: a changed v4 segment, or a start document of another schema", async () => {
    const tampered = { ...pageV4(v4, 0, 2), segments: [v4.segments[0], v4.segments[1]!.replace("Drugi", "Druga")] };
    expect(await loadReplay(DOC, () => true, scripted([ok(tampered)]).fetcher)).toStrictEqual({ kind: "damaged", part: null, parts: 2 });
    expect(await loadReplay(DOC, () => true, scripted([ok(pageV4(v4, 0, 2, V3_START_JCS))]).fetcher))
      .toStrictEqual({ kind: "damaged", part: 1, parts: 2 });
    expect(await buildReplayTimeline(recordV4(v4, V3_START_JCS), createBrowserReplayStepsV4()))
      .toStrictEqual({ ok: false, reason: "document_mismatch", segment: 0 });
  });

  it("each replayer refuses the other's format: v4 is never read as v3, nor v3 as v4", async () => {
    expect(await buildReplayTimeline(recordV4(v4), createBrowserReplayStepsV3()))
      .toStrictEqual({ ok: false, reason: "invalid_segment", segment: 0 });
    const v3 = await buildRecordV3([[typeAtV3(1, "Sintetična")]]);
    const recordV3 = { startDocument: V3_START_JCS, segments: v3.segments, head: v3.head, resumeDocuments: {}, sessionBreakAboveMinutes: 30 };
    expect(await buildReplayTimeline(recordV3, createBrowserReplayStepsV4()))
      .toStrictEqual({ ok: false, reason: "invalid_segment", segment: 0 });
  });
});

describe("IP-14: the active team record and its senders in one verified reading", () => {
  const a = "a".repeat(16);
  const b = "b".repeat(16);
  const minute = (i: number) => `2026-10-12T08:0${i}:00.000Z`;
  function teamPage(record: BuiltRecord, from: number, size: number, givenName = "Ana") {
    const page = pageOf(record, from, size);
    const end = record.segments.length - 1;
    return {
      ...page, replayFormat: "ductura.replay-authors.v1", notice: "not_authorship_evidence",
      persons: [{ person: a, givenName, familyName: "Izmišljena" }, { person: b, givenName: null, familyName: null }],
      authors: page.segments.map((_, i) => from + i === 1 ? { person: b, session: 2 } : { person: a, session: 1 }),
      sessions: from ? [] : [
        { person: a, number: 1, firstIndex: 0, lastIndex: end, startedAt: minute(0), endedAt: minute(end) },
        { person: b, number: 2, firstIndex: 1, lastIndex: 1, startedAt: minute(1), endedAt: minute(1) },
      ],
      resolutions: {}, restores: {}, suggestions: {},
      arrivals: Object.fromEntries(page.segments.map((s, i) => [sha(s), { receivedAt: minute(from + i), late: false }]).reverse()),
    };
  }
  const active = () => true;
  const team = (body: unknown) => loadTeamReplay(DOC, active, scripted([ok(body)]).fetcher);

  it("uses only the sender route, protocol and pinned continuation, never ordinary session spans", async () => {
    const { fetcher, bodies } = scripted([ok(teamPage(one, 0, 2)), ok(teamPage(one, 2, 1))]);
    const read = await loadTeamReplay(DOC, active, fetcher);
    expect(bodies).toEqual([{ documentId: DOC, from: 0 }, { documentId: DOC, from: 2, head: one.head }]);
    for (const [url, init] of fetcher.mock.calls) {
      expect(new URL(String(url)).pathname).toBe("/api/v1/evidence/replay-authors");
      expect(new Headers(init?.headers).get("ductus-protocol")).toBe("1");
      expect(init).toMatchObject({ credentials: "same-origin", cache: "no-store" });
    }
    if (read.kind !== "ok") throw new Error(read.kind);
    expect(read).not.toHaveProperty("sessions");
    expect(read.player.documentAt(3)).toStrictEqual(one.ends[2].toJSON());
    const names = read.player.entries.flatMap(e => e.entry === "change" ? [read.senders.senderAt(e.change.segment)?.name.givenName] : []);
    expect(names).toEqual(["Ana", null, "Ana"]);
  });

  it("binds a lookup to the verified original and rejects other heads of the same length", async () => {
    const loaded = await loadReplay(DOC, active, scripted([ok(pageOf(one, 0, 3))]).fetcher);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    const lookup = senderLookup(loaded.player)!;
    expect(senderLookup({ ...loaded.player })).toBeNull();
    const other = recordOf("xyz");
    expect(other.head).not.toEqual(one.head);
    expect(await lookup(active, scripted([ok(teamPage(other, 0, 3))]).fetcher)).toBe("changed");
    expect(await lookup(() => false, scripted([]).fetcher)).toBe("signedOut");
    expect(await lookup(active, scripted(["offline"]).fetcher)).toBe("unavailable");
    expect(await lookup(active, scripted([{ status: 404 }]).fetcher)).toBe("notFound");
    expect(await lookup(active, scripted([{ status: 401 }]).fetcher)).toBe("signedOut");
    const solo = teamPage(one, 0, 3);
    solo.persons.pop();
    solo.sessions.pop();
    solo.authors[1] = solo.authors[0]!;
    expect(await lookup(active, scripted([ok(solo)]).fetcher)).toBe("single");
    const result = await lookup(active, scripted([ok(teamPage(one, 0, 3))]).fetcher);
    if (typeof result === "string") throw new Error(result);
    expect(result!.names()[0]).toBe(result!.senderAt(2)!.name);
    expect(result!.names()[1]).toBe(result!.senderAt(1)!.name);
  });

  it("refuses a valid chain for another document before reading further or exposing senders", async () => {
    for (const size of [3, 1]) {
      const { fetcher } = scripted([ok(teamPage(one, 0, size)), ok(teamPage(one, 1, 2))]);
      const read = await loadTeamReplay("doc-other-z1", active, fetcher);
      expect(read).toEqual({ kind: "unavailable" });
      expect(fetcher).toHaveBeenCalledTimes(1);
    }
  });

  it("rejects a changed list or pin after a valid first page without a partial result", async () => {
    const next = teamPage(one, 2, 1);
    for (const later of [teamPage(one, 2, 1, "Iva"), { ...next, head: { ...next.head, segmentHash: sha("other") } }]) {
      const { fetcher } = scripted([ok(teamPage(one, 0, 2)), ok(later)]);
      expect(await loadTeamReplay(DOC, active, fetcher)).toEqual({ kind: "unavailable" });
    }
  });

  it("requires a declared JSON success before exposing a sender", async () => {
    const wrongType = async () => new Response(JSON.stringify(teamPage(one, 0, 3)));
    expect(await loadTeamReplay(DOC, active, wrongType)).toEqual({ kind: "unavailable" });
  });

  it("discards the first sender list and pin on 409 and bounds retries", async () => {
    const { fetcher, bodies } = scripted([ok(teamPage(one, 0, 1)), changed, ok(teamPage(other, 0, 4, "Iva"))]);
    const read = await loadTeamReplay(DOC, active, fetcher);
    expect(bodies).toEqual([{ documentId: DOC, from: 0 }, { documentId: DOC, from: 1, head: one.head }, { documentId: DOC, from: 0 }]);
    if (read.kind !== "ok") throw new Error(read.kind);
    expect(read.senders.senderAt(0)?.name.givenName).toBe("Iva");
    expect(read.player.documentAt(4)).toStrictEqual(other.ends[3].toJSON());
    const retry = scripted([changed, changed, changed]);
    expect(await loadTeamReplay(DOC, active, retry.fetcher)).toEqual({ kind: "unavailable" });
    expect(retry.bodies).toHaveLength(REPLAY_RESTARTS + 1);
  });

  it.each([[401, "signedOut"], [404, "notFound"], [503, "unavailable"]] as const)(
    "never falls back to another route after %i on the last page", async (status, kind) => {
      const { fetcher } = scripted([ok(teamPage(one, 0, 1)), { status }, ok(pageOf(one, 0, 3))]);
      const result = await loadTeamReplay(DOC, active, fetcher);
      expect(result.kind).toBe(kind);
      expect(result).not.toHaveProperty("senders");
      expect(fetcher).toHaveBeenCalledTimes(2);
    },
  );

  it("rejects foreign marks and mismatched session minutes at either edge", async () => {
    const valid = teamPage(one, 0, 3);
    const foreign = sha("foreign");
    for (const i of [0, 1, 2]) {
      const hash = sha(one.segments[i]!);
      const arrivals = { ...valid.arrivals, [hash]: { receivedAt: minute(i + 1), late: false } };
      expect(await team({ ...valid, arrivals })).toEqual({ kind: "unavailable" });
      delete arrivals[hash];
      arrivals[foreign] = { receivedAt: minute(i), late: false };
      expect(await team({ ...valid, arrivals })).toEqual({ kind: "unavailable" });
    }
    expect(await team({ ...valid, resolutions: { [foreign]: { kind: "keep_local", conflictBaseRevision: 0 } } })).toEqual({ kind: "unavailable" });
    expect(await team(pageOf(one, 0, 3))).toEqual({ kind: "unavailable" });
    expect(await loadReplay(DOC, active, scripted([ok(valid)]).fetcher)).toEqual({ kind: "unavailable" });
  });

  it("never returns senders for a broken chain or a reconstruction that stopped before the end", async () => {
    const tampered = { ...one, segments: one.segments.map(s => s.replace('"Y"', '"W"')) };
    const refusal = await team(teamPage(tampered, 0, 3));
    expect(refusal.kind).toBe("damaged");
    expect(refusal).not.toHaveProperty("senders");
    const broken = buildRecord(start, [
      { at: "10:00", events: [typeAt(17, "X")] },
      { at: "10:05", from: other.ends[2], events: [typeAt(17, "!")] },
      { at: "10:06", events: [typeAt(17, "?")] },
    ]);
    expect(await team(teamPage(broken, 0, 3))).toEqual({ kind: "unavailable" });
  });

  it("drops the result on a session change during a request or during verification", async () => {
    let current = true;
    const valid = teamPage(one, 0, 3);
    const sent = scripted([ok(valid)]);
    const read = await loadTeamReplay(DOC, () => current, async (input, init) => {
      current = false;
      return sent.fetcher(input, init);
    });
    expect(read).toEqual({ kind: "signedOut" });
    current = true;
    expect(await loadTeamReplay(DOC, () => current, scripted([ok(valid)]).fetcher, () => { current = false; })).toEqual({ kind: "signedOut" });
    const blocked = scripted([ok(valid)]);
    expect(await loadTeamReplay(DOC, () => false, blocked.fetcher)).toEqual({ kind: "signedOut" });
    expect(blocked.fetcher).not.toHaveBeenCalled();
  });
});
