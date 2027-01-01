import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../../src/client/api.ts";
import { fakeChangesPort, FAKE_BLOCKS } from "./fake-port";
import { changeItems, markWorkReviewed, otherMoves, seenRevision, type ChangeBlock, type ChangesPort } from "./model";
import { changesPortFor, markChangesReviewed, readChanges } from "./port";

const ID = "3c9f0a1e-7b2d-4e5f-8a6b-1c2d3e4f5a60";
const BASE = "https://ductura.invalid";

function serverCall(status: number, body: unknown, seen: string[] = []) {
  return createApi({
    baseUrl: BASE,
    fetchImpl: async (input, init) => {
      seen.push(`${init?.method ?? "GET"} ${String(input)}`);
      return Response.json(body, { status });
    },
  });
}

// Deliberately not in document order, with repeated text: the list must keep the server's order and every block.
const SERVER_BLOCKS: readonly ChangeBlock[] = [
  { kind: "paragraph", text: "Ogledni odlomak B.", change: "added" },
  { kind: "heading", level: 2, text: "Ogledni podnaslov", change: "unchanged" },
  { kind: "paragraph", text: "Ogledni odlomak B.", change: "removed" },
  { kind: "quote", text: "Ogledni navod.", change: "unchanged" },
  { kind: "paragraph", text: "Ogledni odlomak A.", change: "added" },
];

describe("changes since the last review (WEB-1704)", () => {
  it("shows the blocks in the server's order, inventing and dropping none", async () => {
    const seen: string[] = [];
    const read = await readChanges(ID, serverCall(200, { reviewedRevision: 3, currentRevision: 6, changed: true, blocks: SERVER_BLOCKS }, seen));
    expect(seen).toEqual([`GET ${BASE}/api/v1/works/${ID}/changes-since-review`]);
    if (read.kind !== "ready") throw new Error("expected ready");
    const items = changeItems(read.snapshot);
    expect(items.map((i) => i.block)).toEqual(SERVER_BLOCKS);
    expect(items.map((i) => i.label)).toEqual(["Dodano", "Bez promjene", "Uklonjeno", "Bez promjene", "Dodano"]);
    expect(new Set(items.map((i) => i.key)).size).toBe(SERVER_BLOCKS.length);
  });

  it("maps a refused or broken read without making changes up", async () => {
    expect(await readChanges(ID, serverCall(401, { error: "unauthorized" }))).toEqual({ kind: "signedOut" });
    expect(await readChanges(ID, serverCall(404, { error: "not_found" }))).toEqual({ kind: "unavailable" });
    expect(await readChanges(ID, serverCall(503, { error: "unavailable" }))).toEqual({ kind: "unavailable" });
    // A body outside the contract is not shown.
    expect(await readChanges(ID, serverCall(200, { reviewedRevision: 1, currentRevision: 2, changed: true, blocks: [{ kind: "x", text: "y", change: "added" }] })))
      .toEqual({ kind: "unavailable" });
  });

  it("uses the structured route only for the detail port and preserves the submitted round", async () => {
    const snapshot = {
      reviewedRevision: 3, currentRevision: 9, fromRevision: 2, toRevision: 5, changed: true,
      blocks: [{ kind: "codeBlock", text: "prvi\ndrugi", change: "added" }],
      moves: [{ nodeId: ID, state: "moved", from: { position: 0, heading: null }, to: { position: 2, heading: "Metoda" } }],
    };
    const seen: string[] = [];
    const call = () => serverCall(200, snapshot, seen);
    expect(await changesPortFor(call, undefined, { structured: true }).read(ID))
      .toEqual({ kind: "ready", snapshot });
    expect(seen).toEqual([`GET ${BASE}/api/v1/works/${ID}/changes-since-review/structured`]);

    seen.length = 0;
    await changesPortFor(call).read(ID);
    expect(seen).toEqual([`GET ${BASE}/api/v1/works/${ID}/changes-since-review`]);
  });

  const legacy = { reviewedRevision: 3, currentRevision: 9, changed: true, blocks: SERVER_BLOCKS };
  const structuredPath = `/api/v1/works/${ID}/changes-since-review/structured`;
  const legacyPath = `/api/v1/works/${ID}/changes-since-review`;

  function detailPort(seen: string[], structured: () => Response, fallback = () => Response.json(legacy), hasRoute?: (id: string) => boolean) {
    const call = createApi({ baseUrl: BASE, fetchImpl: async (input) => {
      const path = new URL(String(input)).pathname;
      seen.push(path);
      return path === structuredPath ? structured() : fallback();
    } });
    return changesPortFor(() => call, hasRoute, { structured: true });
  }

  it("falls back once on a real HTTP 404 or immediately if the local extract lacks the structured operation", async () => {
    const seen: string[] = [];
    const missing = () => Response.json({ error: "not_found" }, { status: 404 });
    expect(await detailPort(seen, missing).read(ID)).toEqual({ kind: "ready", snapshot: legacy });
    expect(seen).toEqual([structuredPath, legacyPath]);
    seen.length = 0;
    expect(await detailPort(seen, missing, missing).read(ID)).toEqual({ kind: "unavailable" });
    expect(seen).toEqual([structuredPath, legacyPath]);
    seen.length = 0;
    expect(await detailPort(seen, missing, undefined, () => false).read(ID)).toEqual({ kind: "ready", snapshot: legacy });
    expect(seen).toEqual([legacyPath]);
  });

  it("does not fall back on refusal, failure, malformed data or transport errors", async () => {
    const seen: string[] = [];
    const unauthorized = () => Response.json({ error: "unauthorized" }, { status: 401 });
    expect(await detailPort(seen, unauthorized).read(ID)).toEqual({ kind: "signedOut" });
    expect(seen.splice(0)).toEqual([structuredPath]);
    for (const response of [
      () => Response.json({ error: "unavailable" }, { status: 503 }),
      () => Response.json({ ...legacy, fromRevision: 2, toRevision: 5, moves: [], blocks: [{ kind: "image", change: "added" }] }),
      () => new Response("{", { status: 404, headers: { "content-type": "application/json" } }),
      () => { throw new Error("transport failure"); },
    ]) {
      expect(await detailPort(seen, response).read(ID)).toEqual({ kind: "unavailable" });
      expect(seen.splice(0)).toEqual([structuredPath]);
    }
  });

  // Received only: absent means a table as wide as the text with equal columns, and the display does not use the fields yet.
  it("reads a table with and without its look, and refuses values outside the contract", async () => {
    const table = { kind: "table", change: "added", header: true, stripes: false, landscape: false, rows: [["Pojam", "Opis"], ["A", "Prvi"]] };
    const answer = (block: object) => ({ ...legacy, fromRevision: 2, toRevision: 5, moves: [], blocks: [block] });
    const seen: string[] = [];
    for (const block of [table, { ...table, columnWidths: [120, 340] }, { ...table, widthPercent: 60, align: "center", rowHeights: [0, 24], columnAligns: ["left", "right"] },
      { ...table, verticalAlign: "center", cellAligns: [{ row: 0, column: 1, horizontal: "center" }, { row: 1, column: 0, vertical: "top" }] },
      { ...table, cellFormulas: [{ row: 1, column: 1, formula: "=1+1" }] },
      { ...table, tableBorder: "none" }, { ...table, tableBorder: "outer" }, { ...table, tableBorder: "three" }]) {
      expect(await detailPort(seen, () => Response.json(answer(block))).read(ID)).toEqual({ kind: "ready", snapshot: answer(block) });
      expect(seen.splice(0)).toEqual([structuredPath]);
    }
    for (const bad of [
      ...[[], [9, 340], [120.5, 340], ["120", 340], null].map((columnWidths) => ({ columnWidths })),
      { widthPercent: 100 }, { widthPercent: 19 }, { align: "left" }, { rowHeights: [401] }, { rowHeights: [] }, { tableBorder: "all" }, { columnAligns: ["justify"] }, { rowHeight: 24 },
      { verticalAlign: "top" }, { cellAligns: [] }, { cellAligns: [{ row: 0, column: 0, horizontal: "justify" }] }, { cellAligns: [{ row: 0, column: 0, color: "red" }] }, { cellAligns: [{ column: 0, vertical: "center" }] },
      { cellFormulas: [] }, { cellFormulas: [{ row: 0, column: 0 }] }, { cellFormulas: [{ row: 0, column: 0, formula: "=1", value: "1" }] },
    ]) {
      expect(await detailPort(seen, () => Response.json(answer({ ...table, ...bad }))).read(ID), JSON.stringify(bad)).toEqual({ kind: "unavailable" });
      expect(seen.splice(0)).toEqual([structuredPath]);
    }
  });

  // Contract v5 §2.26. Received only: the display does not use the fields yet.
  it("reads a code block with and without its extras, and refuses values outside the contract", async () => {
    const code = { kind: "codeBlock", change: "added", text: "a = 1\nb = 2" };
    const answer = (block: object) => ({ ...legacy, fromRevision: 2, toRevision: 5, moves: [], blocks: [block] });
    const seen: string[] = [];
    for (const block of [code, { ...code, highlightLines: [{ from: 1, to: 2 }], origin: { fileName: "zbroj.py", fromLine: 10, toLine: 11 }, role: "after" }, { ...code, origin: { fromLine: 1, toLine: 1 } }]) {
      expect(await detailPort(seen, () => Response.json(answer(block))).read(ID)).toEqual({ kind: "ready", snapshot: answer(block) });
      expect(seen.splice(0)).toEqual([structuredPath]);
    }
    for (const bad of [{ role: "input" }, { highlightLines: [{ from: 1 }] }, { origin: { fileName: "a" } }, { origin: { fromLine: 1, toLine: 1, path: "a" } }]) {
      expect(await detailPort(seen, () => Response.json(answer({ ...code, ...bad }))).read(ID), JSON.stringify(bad)).toEqual({ kind: "unavailable" });
      expect(seen.splice(0)).toEqual([structuredPath]);
    }
  });

  // ED-POB-120. Received only: the card shows such a block as changed, as before.
  it("reads a move with and without the formatting mark, and refuses any value but true", async () => {
    const move = { nodeId: ID, state: "changed", from: { position: 0, heading: null }, to: { position: 0, heading: null } };
    const answer = (mark: object) => ({ ...legacy, fromRevision: 2, toRevision: 5, moves: [{ ...move, ...mark }] });
    const reads = [
      (body: object) => readChanges(ID, serverCall(200, body)),
      (body: object) => detailPort([], () => Response.json(body)).read(ID),
    ];
    for (const read of reads) {
      for (const mark of [{}, { formatting: true }]) {
        const result = await read(answer(mark));
        expect(result).toEqual({ kind: "ready", snapshot: answer(mark) });
        if (result.kind !== "ready") return;
        const [shown] = otherMoves(result.snapshot, changeItems(result.snapshot));
        expect(shown).toMatchObject({ state: "changed", ...mark });
      }
      for (const formatting of [false, "true", 1, null, {}]) {
        expect(await read(answer({ formatting })), JSON.stringify(formatting)).toEqual({ kind: "unavailable" });
      }
    }
  });

  it("counts a work as reviewed only when the server confirmed it", async () => {
    const seen: string[] = [];
    expect(await markChangesReviewed(ID, 6, serverCall(200, { reviewedRevision: 6, reviewedAt: "2026-11-21T10:00:00.000Z" }, seen)))
      .toEqual({ kind: "marked", reviewedRevision: 6, reviewedAt: "2026-11-21T10:00:00.000Z" });
    expect(seen).toEqual([`POST ${BASE}/api/v1/works/${ID}/review/v2`]);
    expect(await markChangesReviewed(ID, 6, serverCall(409, { error: "conflict" }))).toEqual({ kind: "rejected" });
    expect(await markChangesReviewed(ID, 6, serverCall(401, { error: "unauthorized" }))).toEqual({ kind: "signedOut" });
    expect(await markChangesReviewed(ID, 6, serverCall(503, { error: "unavailable" }))).toEqual({ kind: "unknown" });
    expect(await markChangesReviewed(ID, 6, serverCall(200, { reviewedRevision: 6 }))).toEqual({ kind: "unknown" });

    const throwing: ChangesPort = { read: async () => ({ kind: "unavailable" }), markReviewed: async () => { throw new Error("x"); } };
    expect(await markWorkReviewed(throwing, ID, 2)).toEqual({ kind: "unknown" });
    const bad: ChangesPort = { ...throwing, markReviewed: async () => ({ kind: "marked", reviewedRevision: 2, reviewedAt: "nije vrijeme" }) };
    expect(await markWorkReviewed(bad, ID, 2)).toEqual({ kind: "unknown" });
  });

  function recordingCall(sent: { path: string; body: unknown }[], answers: (() => Response)[]) {
    return createApi({ baseUrl: BASE, fetchImpl: async (input, init) => {
      sent.push({ path: new URL(String(input)).pathname, body: init?.body == null ? null : JSON.parse(String(init.body)) });
      return answers.shift()!();
    } });
  }
  const seenPath = `/api/v1/works/${ID}/review/v2`;
  const olderPath = `/api/v1/works/${ID}/review`;

  it("sends the revision the teacher saw, once, and a refusal of it records nothing", async () => {
    const refusals = [[400, "invalid_json"], [403, "forbidden"], [409, "conflict"], [422, "invalid_input"]] as const;
    for (const [status, error] of refusals) {
      const sent: { path: string; body: unknown }[] = [];
      const call = recordingCall(sent, [() => Response.json({ error }, { status })]);
      expect(await markChangesReviewed(ID, 5, call), error).toEqual({ kind: "rejected" });
      expect(sent).toEqual([{ path: seenPath, body: { reviewedRevision: 5 } }]);
    }
  });

  it("does not try the older route after a failure or a lost session", async () => {
    for (const [status, kind] of [[401, "signedOut"], [503, "unknown"]] as const) {
      const sent: { path: string; body: unknown }[] = [];
      const call = recordingCall(sent, [() => Response.json({ error: status === 401 ? "unauthorized" : "unavailable" }, { status })]);
      expect(await markChangesReviewed(ID, 5, call)).toEqual({ kind });
      expect(sent.map(({ path }) => path)).toEqual([seenPath]);
    }
  });

  it("uses the older route, without a body, only on a server that lacks the new one", async () => {
    const missing = () => new Response("<!doctype html>", { status: 404, headers: { "content-type": "text/html" } });
    const older = { reviewedRevision: 6, reviewedAt: "2026-11-21T10:00:00.000Z" };
    const sent: { path: string; body: unknown }[] = [];
    // The answer names what that server marked: the current revision, not the one the teacher saw.
    expect(await markChangesReviewed(ID, 5, recordingCall(sent, [missing, () => Response.json(older)]))).toEqual({ kind: "marked", ...older });
    expect(sent).toEqual([{ path: seenPath, body: { reviewedRevision: 5 } }, { path: olderPath, body: null }]);

    // A work the caller may not review is refused by both.
    const refused = () => Response.json({ error: "not_found" }, { status: 404 });
    expect(await markChangesReviewed(ID, 5, recordingCall([], [refused, refused]))).toEqual({ kind: "rejected" });
  });

  it("takes the end of the shown range as seen, not a newer live revision", () => {
    const snapshot = { reviewedRevision: 3, currentRevision: 9, changed: true, blocks: [] };
    expect(seenRevision({ ...snapshot, fromRevision: 3, toRevision: 5 })).toBe(5);
    expect(seenRevision(snapshot)).toBe(9);
    expect(seenRevision({ ...snapshot, fromRevision: null, toRevision: null })).toBeNull();
  });

  it("offers marking only when the contract has the review route", () => {
    expect(changesPortFor(() => serverCall(200, {}), () => true).markReviewed).toBeTypeOf("function");
    expect(changesPortFor(() => serverCall(200, {}), () => false).markReviewed).toBeUndefined();
    expect(changesPortFor().markReviewed).toBeTypeOf("function");
  });

  it("the fake port answers in the same shapes (tests only)", async () => {
    const port = fakeChangesPort();
    const first = await port.read(ID);
    if (first.kind !== "ready") throw new Error("expected ready");
    expect(first.snapshot.blocks).toEqual(FAKE_BLOCKS);
    expect((await markWorkReviewed(port, ID, 5)).kind).toBe("marked");
    const after = await port.read(ID);
    expect(after.kind === "ready" && after.snapshot.changed).toBe(false);
  });
});
