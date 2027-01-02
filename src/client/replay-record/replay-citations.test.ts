import { describe, expect, it, vi } from "vitest";

import { sha256WebCrypto } from "@/domain/forensics/crypto";
import { canonicalizeJcs } from "@/domain/forensics/jcs";
import { tiptapToCanonicalV4 } from "../../../packages/editor-core/src/editor/interop-v4";
import { citationChangesOf } from "./replay-citations";
import { buildReplayPlayer } from "./replay-player";
import { buildRecordV3, V3_SOURCE, V3_START_JCS, v3Schema, v3Start } from "./replay-record-v3.fixture";
import { buildRecordV4, splitAtV4, typeAtV4, v4Schema, v5Schema, v4Start, V4_SECOND_NODE_ID, V4_START_JCS, type V4Edit } from "./replay-record-v4.fixture";
import { createBrowserReplayStepsV3, createBrowserReplayStepsV4 } from "./replay-steps";

const first = v4Start.firstChild!.attrs.nodeId;
const boxId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const sourceId = V3_SOURCE.id;
const cite = (locator = "7") => v4Schema.nodes.citation!.create({ sourceId, locator });
const source: V4Edit = (s) => s.tr.setDocAttribute("sources", [V3_SOURCE]);
const at = (paragraphId: string | null, beforeCount: number, afterCount: number, locator = "7", blockId = paragraphId) =>
  ({ paragraphId, blockId, sourceId, locator, via: null, rq: null, beforeCount, afterCount });

async function history(...edits: V4Edit[]) {
  const { segments, head } = await buildRecordV4([[source, ...edits]]);
  expect(JSON.parse(segments[0]!).events).toHaveLength(edits.length + 1);
  const player = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  return player.entries.flatMap((entry) => entry.entry === "change" && entry.change.citationChanges
    ? [{ index: entry.change.index, rows: entry.change.citationChanges }] : []);
}

describe("the purpose of a citation in the replay (R-190)", () => {
  it("is on the row of a citation that has one, and absent from one without", () => {
    const doc = (...atoms: Record<string, unknown>[]) =>
      v5Schema.node("doc", null, [v5Schema.node("paragraph", { nodeId: boxId }, atoms.map((attrs) => v5Schema.nodes.citation!.create(attrs)))]);
    const rows = citationChangesOf(doc(), doc({ sourceId, purpose: "data" }, { sourceId }), { stepType: "replace", slice: { content: [{ type: "citation" }] } }, 1, 1, 3)!;
    expect(rows.map((row) => row.purpose)).toEqual(["data", undefined]);
  });
});

describe("the citation of a table cell in the replay (R-79)", () => {
  it("is counted on its table, and a move to another cell changes nothing", () => {
    const doc = (...cellCitations: object[]) => v5Schema.node("doc", null, [v5Schema.nodes.table!.create({
      nodeId: boxId, header: false, stripes: false, landscape: false, rows: [["Ogledna", "ćelija"]], cellCitations: cellCitations.length > 0 ? cellCitations : null })]);
    const cell = (column: number) => ({ row: 0, column, sourceId, locator: "7" });
    const step = (to: ReturnType<typeof doc>) => ({ stepType: "replace", slice: { content: [to.firstChild!.toJSON()] } });
    const changed = (from: ReturnType<typeof doc>, to: ReturnType<typeof doc>) => citationChangesOf(from, to, step(to), 0, 1, 1);
    expect(changed(doc(), doc(cell(1)))).toMatchObject([{ blockId: boxId, sourceId, locator: "7", beforeCount: 0, afterCount: 1 }]);
    expect(changed(doc(cell(0)), doc(cell(1))) ?? []).toEqual([]);
  });
});

describe("verified citation counts (R-8)", () => {
  it("counts identical atoms, ignores text shifts and records both locator counts without pairing occurrences", async () => {
    expect(await history(
      (s) => s.tr.insert(1, [cite(), cite()]),
      typeAtV4(1, "A"),
      (s) => s.tr.replaceWith(2, 3, cite("8")),
      (s) => s.tr.delete(3, 4),
    )).toEqual([
      { index: 2, rows: [at(first, 0, 2)] },
      { index: 4, rows: [at(first, 2, 1), at(first, 0, 1, "8")] },
      { index: 5, rows: [at(first, 1, 0)] },
    ]);
  });

  it("keeps otherwise identical v3 citations distinct by via and request id", async () => {
    const attrs = { sourceId, locator: "7", via: "Ogledni izvor" };
    const citation = v3Schema.nodes.citation!;
    const content = [citation.create({ sourceId, locator: "7" }), citation.create(attrs), citation.create({ ...attrs, rq: boxId })];
    const { segments, head } = await buildRecordV3([[(s) => s.tr.setDocAttribute("sources", [V3_SOURCE]).insert(1, content)]]);
    const player = await buildReplayPlayer({ startDocument: V3_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV3());
    if (!player.ok) throw new Error(player.reason);
    const plain = at(v3Start.firstChild!.attrs.nodeId, 0, 1);
    expect(player.entries.flatMap((e) => e.entry === "change" ? e.change.citationChanges ?? [] : []))
      .toEqual([plain, { ...plain, via: attrs.via }, { ...plain, via: attrs.via, rq: boxId }]);
  });

  it("reports both paragraph counts for a split and a join", async () => {
    expect(await history(
      (s) => s.tr.insert(1, [cite(), cite()]),
      splitAtV4(2),
      (s) => s.tr.join(3),
    )).toEqual([
      { index: 2, rows: [at(first, 0, 2)] },
      { index: 3, rows: [at(first, 2, 1), at(null, 0, 1)] },
      { index: 5, rows: [at(first, 1, 2), at(V4_SECOND_NODE_ID, 1, 0)] },
    ]);
  });

  it("never assigns an unidentified split paragraph to its neighbour", async () => {
    expect(await history(
      (s) => s.tr.insert(1, cite()),
      splitAtV4(1),
    )).toEqual([
      { index: 2, rows: [at(first, 0, 1)] },
      // At the leading edge too the paragraph is divided: its citation passes to the new block in one step.
      { index: 3, rows: [at(first, 1, 0), at(null, 0, 1)] },
    ]);
  });

  it("keeps the paragraph id when wrapped and counts a new citation inside its box", async () => {
    expect(await history(
      (s) => s.tr.insert(1, cite()),
      (s) => s.tr.wrap(s.doc.resolve(1).blockRange()!, [{ type: v4Schema.nodes.box!, attrs: { nodeId: boxId, kind: "theorem" } }]),
      (s) => s.tr.insert(2, cite()),
    )).toEqual([
      { index: 2, rows: [at(first, 0, 1)] },
      { index: 5, rows: [at(first, 1, 2, "7", boxId)] },
    ]);
  });

  it("does not interpret text or attribution in a table as a citation", async () => {
    const table = v4Schema.nodes.table!.create({
      nodeId: boxId, rows: [["A", sourceId], ["B", "7"]], header: true, stripes: false, landscape: false, source: sourceId,
    });
    expect(await history((s) => s.tr.insert(s.doc.content.size, table))).toEqual([]);
  });

  it("does not turn a resume snapshot into a citation step", async () => {
    const r = await buildRecordV4([[source], [(s) => s.tr.insert(1, cite())], [typeAtV4(1, "A"), (s) => s.tr.delete(2, 3)]]);
    const snapshot = tiptapToCanonicalV4(r.ends[1]!.toJSON());
    if (!snapshot.ok) throw new Error("invalid fixture snapshot");
    const checkpoint = canonicalizeJcs(snapshot.doc);
    const tail = canonicalizeJcs({ ...JSON.parse(r.segments[2]!), predecessorSegmentHash: r.hashes[0] });
    const record = {
      startDocument: V4_START_JCS, segments: [r.segments[0]!, tail],
      head: { segmentCount: 2, segmentHash: await sha256WebCrypto(tail) },
    };
    for (const resume of [true, false]) {
      const resumeDocuments = resume ? { [await sha256WebCrypto(checkpoint)]: checkpoint } : {};
      const player = await buildReplayPlayer({ ...record, resumeDocuments }, createBrowserReplayStepsV4());
      if (!player.ok) throw new Error(player.reason);
      expect(player.end).toBe(resume ? "complete" : "stopped");
      expect(player.entries.flatMap((e) => e.entry === "change" ? e.change.citationChanges ?? [] : []))
        .toEqual(resume ? [at(first, 1, 0)] : []);
    }
  });

  it("skips document traversal for typing before many citations", () => {
    const paragraph = v4Schema.nodes.paragraph!.create({ nodeId: first }, Array.from({ length: 500 }, () => cite()));
    const doc = v4Schema.nodes.doc!.create({ sources: [V3_SOURCE] }, paragraph);
    const typed = doc.replace(1, 1, v4Schema.nodes.paragraph!.create(null, v4Schema.text("A")).slice(0, 1));
    const scan = vi.spyOn(doc, "nodesBetween");
    expect(citationChangesOf(doc, typed, { stepType: "replace", slice: { content: [{ type: "text", text: "A" }] } }, 1, 1, 2)).toBeUndefined();
    expect(scan).not.toHaveBeenCalled();
  });
});

describe("citations with more than one source in v5", () => {
  const block = (attrs: object) => v5Schema.node("doc", null, [
    v5Schema.node("paragraph", { nodeId: first }, v5Schema.node("citation", attrs)),
  ]);
  const changes = (before: object, after: object) => citationChangesOf(block(before), block(after),
    { stepType: "replace", slice: { content: [{ type: "citation" }] } }, 1, 2, 2);

  it("counts additional slots even for the same source, without counting the unchanged first slot", () => {
    const item = { sourceId, locator: "4", locatorKind: "article" };
    const repeated = { ...item, also: Array(19).fill(item) };
    const added = changes(item, repeated);
    expect(added?.map(row => row.position)).toEqual(Array.from({ length: 19 }, (_, i) => i + 2));
    expect(added?.every(row => row.sourceId === sourceId && row.beforeCount === 0 && row.afterCount === 1)).toBe(true);
    expect(changes(repeated, repeated)).toBeUndefined();
    expect(changes(repeated, item)?.every(row => row.beforeCount === 1 && row.afterCount === 0)).toBe(true);
  });

  it.each([{ locatorKind: "article" }, { prefix: "vidi" }, { suffix: "i dalje" }, { suppressAuthor: true }, { via: "Ogledni izvor" }])(
    "distinguishes a change to an individual source attribute %j", patch => {
      const row = { sourceId, locator: "4", locatorKind: "page" };
      const previous = { sourceId, also: [row] };
      const next = { sourceId, also: [{ ...row, ...patch }] };
      expect(changes(previous, next)).toMatchObject([
        { ...row, position: 2, beforeCount: 1, afterCount: 0 },
        { ...row, ...patch, position: 2, beforeCount: 0, afterCount: 1 },
      ]);
    });
});
