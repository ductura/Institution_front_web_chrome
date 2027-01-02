import { beforeAll, describe, expect, it, vi } from "vitest";
import { REVISION_ZERO_NODE_ID } from "@/domain/document/revision-zero";
import { canonicalizeJcs, type JcsJsonValue } from "@/domain/forensics/jcs";
import { fetchReplayRecord, loadReplay, REPLAY_PAGE_FORMAT } from "../replay";
import { PARAGRAPH_RESTORES_TIMEOUT_MS, readParagraphRestores } from "../paragraph-restores";
import type { RestoreMark, SuggestionMark } from "../replay-marks";
import { buildReplayPlayer, type ReplayRecord } from "./replay-player";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV4 } from "./replay-steps";
import { buildRecordV4, typeAtV4, V4_DOCUMENT_ID, V4_START_JCS, type V4RecordedEdit } from "./replay-record-v4.fixture";
import { buildRecord, jcsOf, recordSchema, sha, startNode } from "./replay-record.fixture";

const restore: RestoreMark = { kind: "restore", revision: 3, restoredFromRevision: 1 };
const suggestion: SuggestionMark = {
  kind: "accepted_suggestion", suggestionId: "00000000-0000-4000-8000-000000000001", authorRole: "teacher", beforeRevision: 1,
  anchor: { nodeId: REVISION_ZERO_NODE_ID, quote: "Prva", prefix: "", suffix: " verzija.", startHint: 0, endHint: 4 },
};
let built: Awaited<ReturnType<typeof buildRecordV4>>;
let record: ReplayRecord;
const plans: V4RecordedEdit[][] = [
    [typeAtV4(1, "Prva verzija.")],
    [state => state.tr.insertText("Nova", 1, 5), typeAtV4(5, " ogledna")],
    [typeAtV4(1, "Privremeno "), {
      source: "unattributed",
      // One recorded restore transaction, deliberately containing two steps.
      edit: state => state.tr.delete(1, state.doc.content.size - 1).insertText("Prva verzija.", 1),
    }],
];

beforeAll(async () => {
  vi.stubGlobal("location", { origin: "http://localhost" });
  built = await buildRecordV4(plans);
  record = { startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    restores: { [built.hashes[2]!]: restore }, suggestions: { [built.hashes[1]!]: suggestion } };
});

function pageOf(value: ReplayRecord, from = 0, size = value.segments.length) {
  const segments = value.segments.slice(from, from + size);
  return { replayFormat: REPLAY_PAGE_FORMAT, segmentCount: value.segments.length, head: value.head, from,
    next: from + segments.length < value.segments.length ? from + segments.length : null,
    startDocument: from === 0 ? value.startDocument : null, segments, resumeDocuments: value.resumeDocuments,
    ...("restores" in value ? { restores: value.restores } : {}),
    ...("suggestions" in value ? { suggestions: value.suggestions } : {}),
    ...("arrivals" in value ? { arrivals: value.arrivals } : {}),
    ...("stepsNotReceived" in value ? { stepsNotReceived: value.stepsNotReceived } : {}),
    ...("resolutions" in value ? { resolutions: value.resolutions } : {}) };
}
const load = (value: ReplayRecord) => loadReplay(V4_DOCUMENT_ID, () => true,
  vi.fn<typeof fetch>().mockResolvedValue(Response.json(pageOf(value))));
const play = (value: ReplayRecord) => buildReplayPlayer(value, createBrowserReplayStepsV4());

describe("changes keep the minutes of their own segment (R-132, R-169)", () => {
  const RECEIVED = "2026-12-24T18:30:00.000Z";
  const changesOf = (player: Awaited<ReturnType<typeof play>>) => {
    if (!player.ok) throw new Error(player.reason);
    return player.entries.flatMap(entry => entry.entry === "change" ? [entry.change] : []);
  };
  const arrivals = () => Object.fromEntries(built.hashes.map((hash, i) => [hash, { receivedAt: RECEIVED, late: i === 1 }]));

  it("keeps event order and distinct late flags even when all receipt minutes coincide", async () => {
    const outcome = await load({ ...record, arrivals: arrivals() });
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    const changes = changesOf(outcome.player);
    const ends = built.segments.map(text => (JSON.parse(text) as { observedEndedAt: string }).observedEndedAt);
    expect(changes.map(c => c.sequence)).toEqual([1, 2, 3, 4, 5, 5]);
    expect(changes.map(c => c.arrival)).toEqual([0, 1, 1, 2, 2, 2].map(segment => ({
      recorded: ends[segment], received: RECEIVED, late: segment === 1,
    })));
    expect(changes.map(({ arrival: _arrival, ...rest }) => rest)).toEqual(changesOf(await play(record)));
  });

  it("collects the marks over the pages and leaves out those past an earlier head", async () => {
    const all = { ...record, arrivals: arrivals(),
      stepsNotReceived: { [built.hashes[0]!]: { statedBy: "client" as const, interruption: { cause: "offline" as const, statedBy: "client" as const } }, [built.hashes[2]!]: { statedBy: "client" as const } } };
    const page = (from: number, size: number) => {
      const of = pageOf(all, from, size);
      const on = built.hashes.slice(from, from + size);
      const only = (marks: object | undefined) => Object.fromEntries(Object.entries(marks ?? {}).filter(([hash]) => on.includes(hash)));
      return Response.json({ ...of, arrivals: only(all.arrivals), restores: only(all.restores), suggestions: only(all.suggestions), stepsNotReceived: only(all.stepsNotReceived) });
    };
    const pages = () => vi.fn<typeof fetch>().mockResolvedValueOnce(page(0, 1)).mockResolvedValueOnce(page(1, 2));
    const whole = await fetchReplayRecord(V4_DOCUMENT_ID, () => true, pages());
    expect(whole.kind === "ok" && whole.record.arrivals).toEqual(all.arrivals);
    expect(whole.kind === "ok" && whole.record.stepsNotReceived).toEqual(all.stepsNotReceived);
    const earlier = await fetchReplayRecord(V4_DOCUMENT_ID, () => true, pages(), undefined, undefined, built.hashes[1]);
    expect(earlier.kind === "ok" && Object.keys(earlier.record.arrivals ?? {}).sort()).toEqual(built.hashes.slice(0, 2).sort());
    expect(earlier.kind === "ok" && Object.keys(earlier.record.stepsNotReceived ?? {})).toEqual([built.hashes[0]]);
  });

  it("rejects partial arrival coverage across pages but still reads older records (M5-17)", async () => {
    const all = arrivals();
    const { startDocument, segments, head, resumeDocuments } = record;
    const page = (from: number, size: number, include: boolean) => {
      const plain = pageOf({ startDocument, segments, head, resumeDocuments }, from, size);
      const marks = Object.fromEntries(built.hashes.slice(from, from + size).map(hash => [hash, all[hash]]));
      return Response.json(include ? { ...plain, arrivals: marks } : plain);
    };
    const read = (first: boolean, last: boolean) => fetchReplayRecord(V4_DOCUMENT_ID, () => true,
      vi.fn<typeof fetch>().mockResolvedValueOnce(page(0, 1, first)).mockResolvedValueOnce(page(1, 2, last)));
    expect((await read(false, false)).kind).toBe("ok");
    expect((await read(true, true)).kind).toBe("ok");
    expect((await read(true, false)).kind).toBe("unavailable");
    expect((await read(false, true)).kind).toBe("unavailable");
  });

  it("refuses a mark of another shape, of no real minute or of a segment that is not there", async () => {
    const good = { receivedAt: RECEIVED, late: true };
    for (const mark of [null, { ...good, delayMinutes: 5 }, { late: true }, { ...good, late: "true" }, { ...good, receivedAt: "2026-12-24T18:30:07.000Z" },
      { ...good, receivedAt: "2026-02-29T18:30:00.000Z" }, { ...good, receivedAt: "2026-13-24T18:30:00.000Z" }]) {
      expect((await load({ ...record, arrivals: { ...arrivals(), [built.hashes[0]!]: mark } } as unknown as ReplayRecord)).kind).toBe("unavailable");
    }
    expect((await load({ ...record, arrivals: { [built.hashes[0]!]: good } })).kind).toBe("unavailable");
    const wrongPage = arrivals();
    delete wrongPage[built.hashes[0]!];
    wrongPage["f".repeat(64)] = good;
    expect((await load({ ...record, arrivals: wrongPage })).kind).toBe("unavailable");
    expect(await play({ ...record, arrivals: { ["f".repeat(64)]: good } })).toMatchObject({ ok: false, reason: "invalid_segment" });
  });
});

describe("server annotations explain verified events without replacing their source", () => {
  it("keeps an accepted suggestion on every event and step of its bound segment", async () => {
    const outcome = await load(record);
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    const { player } = outcome;
    const changes = player.entries.flatMap(entry => entry.entry === "change" ? [entry.change] : []);
    const history = player.paragraphHistory(REVISION_ZERO_NODE_ID).filter(entry => entry.entry === "change");
    for (const rows of [changes, history]) {
      expect(rows.map(row => row.suggestion)).toEqual([
        undefined, { beforeRevision: 1, authorRole: "teacher" }, { beforeRevision: 1, authorRole: "teacher" },
        undefined, undefined, undefined,
      ]);
      expect(rows.map(row => row.restore)).toEqual([
        undefined, undefined, undefined, undefined,
        { revision: 3, restoredFromRevision: 1 }, { revision: 3, restoredFromRevision: 1 },
      ]);
      expect(rows.map(row => row.source)).toEqual(["editor", "editor", "editor", "editor", "unattributed", "unattributed"]);
      expect(JSON.stringify(rows)).not.toContain(suggestion.suggestionId);
      expect(JSON.stringify(rows)).not.toContain('"anchor"');
    }
    expect(player.documentAt(player.total)).toEqual(player.documentAt(1));
    expect(player.documentAt(player.total)).toEqual(built.ends[2]!.toJSON());
  });

  it("retains valid overlapping restore, suggestion and keep_local marks", async () => {
    const overlap = { ...record,
      suggestions: { [built.hashes[2]!]: { ...suggestion, beforeRevision: 2 } },
      resolutions: { [built.hashes[2]!]: { kind: "keep_local" as const, conflictBaseRevision: 1 } } };
    const loaded = await load(overlap);
    if (loaded.kind !== "ok") throw new Error(loaded.kind);
    for (const player of [await play(overlap), loaded.player]) {
      if (!player.ok) throw new Error("overlapping annotations were rejected");
      const changes = player.entries.flatMap(entry => entry.entry === "change" ? [entry.change] : []);
      expect(changes[3]).toMatchObject({ resolution: { conflictBaseRevision: 1 }, suggestion: { beforeRevision: 2, authorRole: "teacher" } });
      expect(changes[3]).not.toHaveProperty("restore");
      for (const last of changes.slice(-2)) expect(last).toMatchObject({
        source: "unattributed", restore: { revision: 3, restoredFromRevision: 1 }, suggestion: { beforeRevision: 2, authorRole: "teacher" },
      });
      expect(player.paragraphHistory(REVISION_ZERO_NODE_ID).at(-1)).toMatchObject({
        restore: { revision: 3, restoredFromRevision: 1 }, suggestion: { beforeRevision: 2, authorRole: "teacher" },
      });
      expect(player.documentAt(player.total)).toEqual(built.ends[2]!.toJSON());
    }
  });

  it("marks only the first change of a segment whose client said that steps before it were not received, and breaks nothing", async () => {
    const marked = { ...record, stepsNotReceived: { [built.hashes[1]!]: { statedBy: "client" as const } } };
    const [loaded, plain] = [await load(marked), await play(record)];
    if (loaded.kind !== "ok" || !plain.ok) throw new Error("the record was rejected");
    for (const player of [await play(marked), loaded.player]) {
      if (!player.ok) throw new Error("the mark was rejected");
      const changes = player.entries.flatMap(entry => entry.entry === "change" ? [entry.change] : []);
      expect(changes.map(change => change.stepsNotReceived)).toEqual([undefined, true, undefined, undefined, undefined, undefined]);
      // The chain is whole: no gap, and with the mark taken off this is the record of before.
      expect(player.entries.some(entry => entry.entry === "gap")).toBe(false);
      expect(player.entries.map(entry => { if (entry.entry === "gap") return entry; const { stepsNotReceived: _, ...change } = entry.change; return { ...entry, change }; }))
        .toStrictEqual(plain.entries);
      expect(player.documentAt(player.total)).toEqual(plain.documentAt(plain.total));
    }
  });

  it("R-143: the change after a break carries the cause the client stated, and one without a statement carries none", async () => {
    const interruption = { cause: "unclean_close" as const, statedBy: "client" as const };
    const player = await play({ ...record, stepsNotReceived: { [built.hashes[1]!]: { statedBy: "client" as const, interruption } } });
    const plain = await play({ ...record, stepsNotReceived: { [built.hashes[1]!]: { statedBy: "client" as const } } });
    if (!player.ok || !plain.ok) throw new Error("the mark was rejected");
    const causes = (of: typeof player) => of.entries.flatMap(entry => entry.entry === "change" && entry.change.stepsNotReceived ? [entry.change.interruption] : []);
    expect(causes(player)).toEqual([interruption]);
    expect(causes(plain)).toEqual([undefined]);
  });

  it("reads a page without the field as before", async () => {
    const outcome = await fetchReplayRecord(V4_DOCUMENT_ID, () => true, async () => Response.json(pageOf(record)));
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    expect(outcome.record).not.toHaveProperty("stepsNotReceived");
  });

  it("drops both annotation maps after a 409 and keeps only the restarted record", async () => {
    const extended = await buildRecordV4([...plans, [typeAtV4(1, "Poslije ")]]);
    expect(extended.segments.slice(0, 3)).toEqual(built.segments);
    const first = pageOf({ ...record, segments: extended.segments, head: extended.head }, 0, 3);
    const unmarked = { ...record, restores: {}, suggestions: {} };
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(first))
      .mockResolvedValueOnce(Response.json({ error: "record_changed" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json(pageOf(unmarked)));
    const outcome = await loadReplay(V4_DOCUMENT_ID, () => true, fetcher);
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    // The last request asks about single paragraphs put back: the restarted record no longer explains its unattributed change.
    expect(fetcher.mock.calls.map(([url]) => String(url).includes("/paragraph-restores"))).toEqual([false, false, false, true]);
    expect(outcome.player.entries.every(entry => entry.entry === "gap" || (!entry.change.restore && !entry.change.suggestion))).toBe(true);
  });
});

describe("the direct player and HTTP reader share annotation validation", () => {
  const bad = (fields: Record<string, unknown>) => ({ ...record, ...fields } as ReplayRecord);
  it("rejects malformed, unbound, duplicate and inconsistent metadata without a partial player", async () => {
    const hash = built.hashes[2]!;
    const marked = (value: unknown) => ({ [hash]: value });
    const cases = [
      bad({ restores: null }), bad({ suggestions: [] }), bad({ resolutions: null }),
      bad({ restores: marked({ ...restore, extra: true }) }),
      bad({ restores: marked({ ...restore, revision: 0 }) }),
      bad({ restores: marked({ ...restore, revision: Number.MAX_SAFE_INTEGER + 1 }) }),
      bad({ restores: marked({ ...restore, restoredFromRevision: restore.revision }) }),
      bad({ restores: { [built.hashes[0]!]: restore } }),
      bad({ restores: { ["f".repeat(64)]: restore } }),
      bad({ suggestions: { ["f".repeat(64)]: suggestion } }),
      bad({ suggestions: marked({ ...suggestion, beforeRevision: 1 }) }),
      bad({ suggestions: marked({ ...suggestion, beforeRevision: Number.MAX_SAFE_INTEGER }) }),
      bad({ suggestions: marked({ ...suggestion, beforeRevision: 2, authorRole: "student" }) }),
      bad({ suggestions: marked({ ...suggestion, beforeRevision: 2, suggestionId: "not-an-id" }) }),
      bad({ suggestions: marked({ ...suggestion, beforeRevision: 2, extra: true }) }),
      ...["startHint", "endHint"].map(key => bad({ suggestions: marked({ ...suggestion, beforeRevision: 2,
        anchor: { ...suggestion.anchor, [key]: Number.MAX_SAFE_INTEGER + 1 } }) })),
      bad({ suggestions: marked({ ...suggestion, beforeRevision: 2, anchor: { ...suggestion.anchor, extra: true } }) }),
      bad({ suggestions: { [built.hashes[1]!]: suggestion, [hash]: { ...suggestion, beforeRevision: 2 } } }),
      bad({ resolutions: marked({ kind: "keep_local", conflictBaseRevision: 1, extra: true }) }),
      bad({ stepsNotReceived: null }), bad({ stepsNotReceived: marked(true) }), bad({ stepsNotReceived: marked({ statedBy: "server" }) }),
      bad({ stepsNotReceived: marked({ statedBy: "client", cause: "x" }) }),
      ...[null, "offline", {}, { cause: "offline" }, { cause: "crash", statedBy: "client" }, { cause: "offline", statedBy: "server" }, { cause: "offline", statedBy: "client", device: "x" }]
        .map(interruption => bad({ stepsNotReceived: marked({ statedBy: "client", interruption }) })),
      bad({ stepsNotReceived: { ["f".repeat(64)]: { statedBy: "client" } } }),
    ];
    for (const value of cases) {
      expect(await play(value)).toMatchObject({ ok: false });
      // An answer that is not a page at all is `unavailable`; a page whose mark contradicts the record is `damaged` (R-73).
      const refused = await load(value);
      expect(["unavailable", "damaged"]).toContain(refused.kind);
      expect(refused).not.toHaveProperty("player");
    }
  });

  it("rejects a suggestion application repeated on a later page", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json(pageOf({ ...record, restores: {} }, 0, 2)))
      .mockResolvedValueOnce(Response.json(pageOf({ ...record,
        suggestions: { [built.hashes[2]!]: { ...suggestion, beforeRevision: 2 } } }, 2, 1)));
    expect(await fetchReplayRecord(V4_DOCUMENT_ID, () => true, fetcher)).toEqual({ kind: "unavailable" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("keeps the server's signed safe anchor hints and largest representable before revision valid", async () => {
    const value = { ...record, restores: {}, suggestions: { [built.hashes[1]!]: { ...suggestion,
      beforeRevision: Number.MAX_SAFE_INTEGER - 1,
      anchor: { ...suggestion.anchor, startHint: Number.MIN_SAFE_INTEGER, endHint: Number.MAX_SAFE_INTEGER },
    } } };
    expect((await play(value)).ok).toBe(true);
    expect((await load(value)).kind).toBe("ok");
  });

  it("keeps canonical bytes, reserved sources, removed ranges and event hashes checked under annotations", async () => {
    type MutableSegment = {
      events: { source: string; steps: { removedSha256?: string }[]; afterDocumentHash: string }[];
      finalDocumentHash: string;
    };
    for (const corrupt of [
      (value: MutableSegment) => { value.events.at(-1)!.source = "applied-suggestion"; },
      (value: MutableSegment) => { value.events.at(-1)!.steps[0]!.removedSha256 = "0".repeat(64); },
      (value: MutableSegment) => { value.events.at(-1)!.afterDocumentHash = "0".repeat(64); value.finalDocumentHash = "0".repeat(64); },
    ]) {
      // Rehash deliberately invalid test bytes so the independent step/source check must reject them too.
      const last = JSON.parse(built.segments[2]!);
      corrupt(last);
      const text = canonicalizeJcs(last as JcsJsonValue), hash = sha(text);
      const value = { ...record, segments: [...built.segments.slice(0, 2), text], head: { segmentCount: 3, segmentHash: hash },
        restores: { [hash]: restore } };
      expect(await play(value)).toMatchObject({ ok: false });
      expect(await load(value)).toEqual({ kind: "damaged", part: 3, parts: 3 });
    }
    expect(await load({ ...record, segments: [built.segments[0]! + " ", ...built.segments.slice(1)] })).toEqual({ kind: "damaged", part: 1, parts: 3 });
  });
});

describe("the document before a change", () => {
  it("uses the verified resume checkpoint instead of the previous recorded document", async () => {
    const elsewhere = recordSchema.nodeFromJSON(startNode.toJSON());
    const changedStart = elsewhere.type.create(elsewhere.attrs, elsewhere.content.replaceChild(0,
      recordSchema.nodes.paragraph!.create({ nodeId: startNode.firstChild!.attrs.nodeId }, recordSchema.text("Drugi tekst."))));
    const r = buildRecord(startNode, [
      { at: "10:00", events: [{ edit: tr => { tr.insert(1, recordSchema.text("X")); } }] },
      { at: "10:05", from: changedStart, events: [{ edit: tr => { tr.insert(1, recordSchema.text("Y")); } }] },
    ]);
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: r.segments, head: r.head,
      resumeDocuments: { [sha(jcsOf(changedStart))]: jcsOf(changedStart) } }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    expect(player.documentBefore(1)).toEqual(startNode.toJSON());
    expect(player.documentBefore(2)).toEqual(changedStart.toJSON());
    expect(player.documentBefore(2)).not.toEqual(player.documentAt(1));
    expect(player.entries).toContainEqual({ entry: "gap", gap: "resumed", beforeIndex: 2 });
    for (const index of [0, -1, 1.5, 3, Number.NaN]) expect(() => player.documentBefore(index)).toThrow(RangeError);
  });
});

// R-205: the marks of single paragraphs are read beside the record, so nothing about them can refuse it.
describe("one paragraph put back from an earlier version", () => {
  const blockId = REVISION_ZERO_NODE_ID;
  const mark = { revision: 3, restoredFromRevision: 1, blockId };
  const plain = () => { const { restores: _restores, suggestions: _suggestions, ...rest } = record; return rest as ReplayRecord; };
  const marksOf = (player: Awaited<ReturnType<typeof play>>) => {
    if (!player.ok) throw new Error(player.reason);
    return player.entries.flatMap(entry => entry.entry === "change" ? [entry.change.restore] : []);
  };
  const answering = (restores: () => Response | Promise<Response>) => vi.fn<typeof fetch>(async (input) =>
    String(input instanceof Request ? input.url : input).endsWith("/paragraph-restores") ? restores() : Response.json(pageOf(plain())));
  const row = (at: number, fields = {}) => ({ segmentHash: built.hashes[at]!, ...mark, ...fields });

  it("marks only the change that put it back, also in the history of that paragraph", async () => {
    const fetchImpl = answering(() => Response.json({ restores: [row(2)] }));
    const outcome = await loadReplay(V4_DOCUMENT_ID, () => true, fetchImpl);
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    // The transaction has two steps, as a whole version put back can; the typing in the same segment has no mark.
    expect(marksOf(outcome.player)).toEqual([undefined, undefined, undefined, undefined, mark, mark]);
    const history = outcome.player.paragraphHistory(blockId);
    expect(history.at(-1)).toMatchObject({ entry: "change", restore: mark });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["a segment the record does not have", () => row(2, { segmentHash: "a".repeat(64) })],
    ["a segment that ends with typing", () => row(1)],
    ["a paragraph the change did not touch", () => row(2, { blockId: "aaaaaaaa-0000-4000-8000-00000000000a" })],
  ])("leaves out a mark of %s and still plays the record", async (_name, of) => {
    const outcome = await loadReplay(V4_DOCUMENT_ID, () => true, answering(() => Response.json({ restores: [of()] })));
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    expect(marksOf(outcome.player).every(found => found === undefined)).toBe(true);
  });

  it.each([
    ["an older server", () => Response.json({ error: "not_found" }, { status: 404 })],
    ["a server that cannot answer", () => Response.json({ error: "unavailable" }, { status: 503 })],
    ["another shape", () => Response.json({ restores: [{ ...row(2), extra: true }] })],
    ["a lost connection", () => Promise.reject(new Error("offline"))],
  ])("plays the record without the mark after %s", async (_name, answer) => {
    const outcome = await loadReplay(V4_DOCUMENT_ID, () => true, answering(answer));
    if (outcome.kind !== "ok") throw new Error(outcome.kind);
    expect(marksOf(outcome.player).every(found => found === undefined)).toBe(true);
  });

  it("does not wait for the marks without an end", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      const reading = readParagraphRestores(V4_DOCUMENT_ID, plain(), () => true, () => new Promise(() => undefined));
      await vi.advanceTimersByTimeAsync(PARAGRAPH_RESTORES_TIMEOUT_MS);
      expect(await reading).toEqual({});
    } finally { vi.useRealTimers(); }
  });

  it("asks nothing when no segment can hold one, or once the session has ended", async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    expect(await readParagraphRestores(V4_DOCUMENT_ID, { segments: plain().segments.slice(0, 2) }, () => true, fetchImpl)).toEqual({});
    expect(await readParagraphRestores(V4_DOCUMENT_ID, plain(), () => false, fetchImpl)).toEqual({});
    // Its one candidate already is a whole version put back.
    expect(await readParagraphRestores(V4_DOCUMENT_ID, record, () => true, fetchImpl)).toEqual({});
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("keeps the whole version where the server names both", async () => {
    const player = await play({ ...record, paragraphRestores: { [built.hashes[2]!]: mark } });
    expect(marksOf(player).at(-1)).toEqual({ revision: 3, restoredFromRevision: 1 });
  });
});
