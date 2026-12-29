import { expect, it, vi } from "vitest";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { studioParagraph } from "./studio-paragraph";

type RecordPlayer = Extract<ReplayPlayer, { ok: true }>;
const id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const paragraph = { type: "paragraph", attrs: { nodeId: id } };
const empty = { type: "doc", content: [] };
const doc = { type: "doc", content: [paragraph] };
const other = { type: "doc", content: [{ type: "box", content: [paragraph] }] };
// Source v4 is present in verified records despite the older player type.
const received = "import" as ReplayPlayerChange["source"];
const change = (index: number, patch: Partial<ReplayPlayerChange>) => ({
  entry: "change" as const,
  change: { index, sequence: 2, segment: 0, source: received, kind: "insert" as const, blockIds: [id], ...patch },
});

function fixture(source: ReplayPlayerChange["source"] = "editor"): RecordPlayer {
  return {
    ok: true, end: "complete", total: 5,
    entries: [
      change(1, { sequence: 1, source: "editor", blockIds: [] }),
      change(2, { studio: "insert", blockIds: [] }),
      change(3, { studio: "continuation" }),
      change(4, { studio: "continuation", blockIds: [] }),
      change(5, { sequence: 3, source }),
    ],
    documentBefore: i => i <= 3 ? empty : doc,
    documentAt: i => i < 3 ? empty : doc,
    paragraphHistory: () => [
      { entry: "change", index: 3, kind: "insert", source: received, studio: "continuation", before: null, after: "A", removed: "", inserted: "A" },
      { entry: "change", index: 5, kind: "insert", source, before: "A", after: "AB", removed: "", inserted: "B" },
    ],
  };
}

it("separates a later import from another kind of text change", () => {
  for (const source of ["editor", "unattributed", received] as const) {
    expect(studioParagraph(fixture(source), id)).toEqual({ origin: 3, edit: { index: 5, anotherImport: source === received } });
  }
});

it("requires a complete Studio event including the remaining steps and a continuous history", () => {
  const record = fixture();
  for (const [i, patch] of [
    [2, { studio: "continuation" }], [2, { source: "unattributed" }],
    [3, { segment: 1 }], [4, { source: "editor" }], [4, { studio: "insert" }], [5, { stepsNotReceived: true }],
  ] as const) {
    const entries = [...record.entries];
    entries[i - 1] = change(i, patch);
    expect(studioParagraph({ ...record, entries }, id)).toBeNull();
  }
  expect(studioParagraph({ ...record, end: "stopped" }, id)).toBeNull();
  expect(studioParagraph({ ...record, entries: record.entries.slice(1) }, id)).toBeNull();
  const prior = record.paragraphHistory(id)[0]!;
  expect(studioParagraph({ ...record, paragraphHistory: () => [prior, prior] }, id)).toBeNull();
});

it("declines reused or ambiguous IDs, including a vanished earlier box, and bounds snapshot reads", () => {
  const record = fixture();
  const repeated = { ...doc, content: [paragraph, paragraph] };
  for (const [at, snapshot] of [[0, doc], [1, other], [2, doc], [4, empty], [4, other], [5, repeated]] as const) {
    expect(studioParagraph({ ...record, documentAt: i => i === at ? snapshot : record.documentAt(i) }, id)).toBeNull();
  }
  const documentAt = vi.fn(record.documentAt);
  const history = record.paragraphHistory(id);
  expect(studioParagraph({ ...record, documentAt, paragraphHistory: () => Array(1000).fill(history[0]) }, id)).toBeNull();
  expect(documentAt).not.toHaveBeenCalled();
});
