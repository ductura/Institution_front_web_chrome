import { describe, expect, it } from "vitest";

import { sha256WebCrypto } from "@/domain/forensics/crypto";
import type { EvidenceSegmentV2 } from "@/domain/forensics/evidence-segment-v2";
import { GOLDEN_IDS, goldenRecord } from "./golden-records.fixture";
import { buildReplayPlayer } from "./replay-player";
import { createBrowserReplayStepsV4 } from "./replay-steps";

// R-179: the same writing gives the same bytes and the same replay in every release.
type ViewNode = { type: string; text?: string; content?: ViewNode[] };
const textOf = (node: ViewNode): string => node.text ?? (node.content ?? []).map(textOf).join("");

describe.each(GOLDEN_IDS)("the golden record %s", (id) => {
  it("has the pinned bytes, every time it is written", async () => {
    const [first, second] = [await goldenRecord(id), await goldenRecord(id)];
    expect(first.record.head?.segmentHash).toBe(first.headHash);
    expect(second.record.segments).toEqual(first.record.segments);
  });

  it("replays to its finished text, whole and the same twice", async () => {
    const { record, paragraphs } = await goldenRecord(id);
    const read = async () => {
      const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
      if (!player.ok) throw new Error(player.reason);
      return player;
    };
    const [one, two] = [await read(), await read()];
    expect(one.end).toBe("complete");
    const sheet = (one.documentAt(one.total) as unknown as ViewNode).content ?? [];
    expect(sheet.filter((node) => node.type === "paragraph").map(textOf)).toEqual(paragraphs);
    expect(two.entries).toEqual(one.entries);
    for (let i = 0; i <= one.total; i++) expect(two.documentAt(i)).toEqual(one.documentAt(i));
  });

  it("keeps every confirmed prefix identical when more segments arrive", async () => {
    const { record } = await goldenRecord(id);
    const full = await buildReplayPlayer(record, createBrowserReplayStepsV4());
    if (!full.ok) throw new Error(full.reason);
    let next = 1;
    let previous: string | null = null;
    if (record.startDocument === null) throw new Error("Missing initial document");
    let documentHash = await sha256WebCrypto(record.startDocument);
    for (const [index, raw] of record.segments.entries()) {
      const segment = JSON.parse(raw) as EvidenceSegmentV2;
      expect(segment.predecessorSegmentHash).toBe(previous);
      expect(segment.initialDocumentHash).toBe(documentHash);
      expect(segment.sequenceFrom).toBe(next);
      for (const event of segment.events) {
        expect(event.sequence).toBe(next++);
        expect(event.beforeDocumentHash).toBe(documentHash);
        documentHash = event.afterDocumentHash;
      }
      expect(segment.sequenceTo).toBe(next - 1);
      expect(segment.finalDocumentHash).toBe(documentHash);
      previous = await sha256WebCrypto(raw);
      const head = { segmentHash: previous, segmentCount: index + 1 };
      const prefix = await buildReplayPlayer({ ...record, head, segments: record.segments.slice(0, index + 1) }, createBrowserReplayStepsV4());
      if (!prefix.ok) throw new Error(prefix.reason);
      expect(prefix.end).toBe("complete");
      for (let step = 0; step <= prefix.total; step++) expect(prefix.documentAt(step)).toEqual(full.documentAt(step));
    }
    expect(previous).toBe(record.head?.segmentHash);
  });

  it("has no break between its segments", async () => {
    const player = await buildReplayPlayer((await goldenRecord(id)).record, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    expect(player.entries.filter((e) => e.entry === "gap" && e.gap !== "starts_later")).toEqual([]);
  });

  it("does not replay once a single character of it is changed", async () => {
    const { record } = await goldenRecord(id);
    const segments = record.segments.map((text, i) => (i === 0 ? text.replace("Ogledn", "ogledn").replace("Prvi", "prvi") : text));
    expect(segments).not.toEqual(record.segments);
    expect((await buildReplayPlayer({ ...record, segments }, createBrowserReplayStepsV4())).ok).toBe(false);
  });
});

it("keeps the formula and the table of the technical record, put in from dialogs and so with no observed source", async () => {
  const player = await buildReplayPlayer((await goldenRecord("technical")).record, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  type AttrNode = { type: string; attrs?: Record<string, unknown>; content?: AttrNode[] };
  const nodes = (node: AttrNode): AttrNode[] => [node, ...(node.content ?? []).flatMap(nodes)];
  const all = nodes(player.documentAt(player.total) as unknown as AttrNode);
  expect(all.filter((node) => node.type === "inlineFormula").map((node) => node.attrs?.tex)).toEqual(["F = m a"]);
  expect(all.filter((node) => node.type === "table").map((node) => node.attrs?.rows)).toEqual([[["Masa", "Sila"], ["2", "19,6"], ["4", "39,2"]]]);
  const sources = player.entries.flatMap((e) => (e.entry === "change" ? [e.change.source] : []));
  // The formula is one change; the table is three: the blocks and the identifiers the editor writes on the two new ones.
  expect(sources.flatMap((source, i) => (source === "editor" ? [] : [`${i + 1} ${source}`]))).toEqual(["4 unattributed", "11 unattributed", "12 unattributed", "13 unattributed"]);
});

it("replays the three states of a formula and the corrected cell of a table, each at its own change", async () => {
  const { record } = await goldenRecord("built");
  const player = await buildReplayPlayer(record, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  type AttrNode = { type: string; attrs?: Record<string, unknown>; content?: AttrNode[] };
  const find = (node: AttrNode, type: string): AttrNode[] => [...(node.type === type ? [node] : []), ...(node.content ?? []).flatMap((child) => find(child, type))];
  const at = (n: number, type: string, field: string) => find(player.documentAt(n) as unknown as AttrNode, type)[0]?.attrs?.[field];
  const states = <T>(read: (n: number) => T) => Array.from({ length: player.total + 1 }, (_, n) => read(n))
    .filter((value, n, all) => n === 0 || JSON.stringify(value) !== JSON.stringify(all[n - 1]));
  expect(states((n) => at(n, "inlineFormula", "tex"))).toEqual([undefined, "F", "F = m", "F = m a"]);
  expect(states((n) => (at(n, "table", "rows") as string[][] | undefined)?.[2]?.[1])).toEqual([undefined, "29,2", "39,2"]);
});

it("preserves both device times when two offline segments arrive in one server minute", async () => {
  const { record, sessions } = await goldenRecord("offline");
  expect(sessions).toMatchObject([{ firstIndex: 0, lastIndex: 1, startedAt: "2026-12-09T18:30:00.000Z", endedAt: "2026-12-09T18:30:00.000Z" }]);
  expect(record.segments.map(raw => (JSON.parse(raw) as EvidenceSegmentV2).observedStartedAt))
    .toEqual(["2026-12-09T10:00:00.000Z", "2026-12-09T12:00:00.000Z"]);
});
