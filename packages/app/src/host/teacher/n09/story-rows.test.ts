// R-23: the record as text. Synthetic record: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ReplaySession } from "@/client/replay";
import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import type { ParagraphHistoryEntry, ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { STORY_TEXT, storyOf } from "./story-rows";
import { storyMessages as t } from "./story.messages.hr";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Step = { cells?: Extract<ParagraphHistoryEntry, { entry: "change" }>["cells"]; block?: string | null; source?: EvidenceSourceV4; removed?: string; inserted?: string; segment?: number; sequence?: number | undefined } & Pick<ReplayPlayerChange, "restore" | "evidenceKind" | "stepsNotReceived">;

function player(steps: readonly Step[], gaps: readonly { gap: "starts_later" | "resumed" | "not_resumed"; beforeIndex: number }[] = []): Player {
  const change = (s: Step, i: number) => ({ index: i + 1, kind: "insert", source: s.source ?? "editor", evidenceKind: s.evidenceKind, stepsNotReceived: s.stepsNotReceived, blockIds: s.block === null ? [] : [s.block ?? "a"], segment: s.segment ?? 0, sequence: s.sequence, ...(s.restore && { restore: s.restore }) });
  const entries = steps.flatMap((s, i) => [...gaps.filter((g) => g.beforeIndex === i + 1).map((g) => ({ entry: "gap", ...g })), { entry: "change", change: change(s, i) }]);
  entries.push(...gaps.filter((g) => g.beforeIndex > steps.length).map((g) => ({ entry: "gap" as const, ...g })));
  const history = (id: string) => steps.flatMap((s, i) => ((s.block ?? "a") === id ? [{ entry: "change", index: i + 1, kind: "insert", source: s.source ?? "editor", before: "", after: "", removed: s.removed ?? "", inserted: s.inserted ?? "", ...(s.cells && { cells: s.cells }) }] : [])) as ParagraphHistoryEntry[];
  return { ok: true, total: steps.length, end: "complete", entries, documentAt: () => null, documentBefore: () => null, paragraphHistory: history } as unknown as Player;
}
const session = (number: number, day: number, segment: number): ReplaySession => ({ number, firstIndex: segment, lastIndex: segment, startedAt: `2026-10-${day}T10:00:00.000Z`, endedAt: `2026-10-${day}T10:20:00.000Z` });

describe("storyOf", () => {
  it("joins neighbouring typing, keeps a paste and a restored version apart and says each day once", () => {
    const days = storyOf(player([
      { inserted: "Og" }, { inserted: "led" }, { source: "paste", inserted: "umetak" }, { segment: 1, removed: "umetak" },
      { segment: 2, source: "unattributed", inserted: "staro", restore: { revision: 3, restoredFromRevision: 1 } },
    ]), [session(1, 14, 0), session(2, 14, 1), session(3, 15, 2)]);
    expect(days.map((d) => t.day(d.date, d.changes, d.kinds))).toEqual([
      "14. 10. 2026.: 4 promjene (upisano 2, izbrisano 1, zalijepljeno 1)", "15. 10. 2026.: 1 promjena (vraćeno 1)",
    ]);
    expect(days[0]!.rows).toMatchObject([
      { first: 1, last: 2, kind: "type", inserted: "Ogled" }, { first: 3, last: 3, kind: "paste" }, { first: 4, last: 4, kind: "delete", removed: "umetak" },
    ]);
    expect(days[1]!.rows).toMatchObject([{ kind: "restore", annotation: "Vraćena verzija 1 kao verzija 3" }]);
  });

  it("keeps a browser report before the change it belongs to without counting it as a change", () => {
    const [day] = storyOf(player([
      { inserted: "A" }, { inserted: "B", sequence: 2, stepsNotReceived: true }, { inserted: "C", sequence: 2 },
    ]), []);
    expect(day!.changes).toBe(3);
    expect(day!.rows).toMatchObject([
      { row: "change", first: 1, last: 1, inserted: "A" },
      { row: "gap", declaredFor: ["c2"], text: "Dio koraka pisanja prije promjene 2 nije zaprimljen.",
        note: expect.stringContaining(messagesHr.replay.stepsNotReceivedNote) },
      { row: "change", first: 2, last: 3, inserted: "BC" },
    ]);
  });

  it("ties a report to every row of its recovery event, even when the paragraph id only returns at the end", () => {
    const [day] = storyOf(player([
      { block: null, sequence: 5, stepsNotReceived: true }, { removed: "A", sequence: 5 },
      { inserted: "AB", sequence: 5 }, { inserted: "C", sequence: 6 },
    ]), []);
    expect(day!.rows).toMatchObject([
      { row: "gap", declaredFor: ["c1", "c2", "c3"] },
      { first: 1 }, { first: 2, removed: "A" }, { first: 3, last: 3, inserted: "AB" }, { first: 4, inserted: "C" },
    ]);
  });

  it("stops at a new segment, another report, a break or an unknown sequence", () => {
    const reports = (steps: Step[], gap = false) => storyOf(player(steps, gap ? [{ gap: "resumed", beforeIndex: 2 }] : []), [])
      .flatMap(day => day.rows.flatMap(row => row.row === "gap" && row.declaredFor ? [row.declaredFor] : []));
    const start: Step = { inserted: "A", stepsNotReceived: true, sequence: 5 };
    const next = { inserted: "B", sequence: 5 };
    expect(reports([start, { ...next, segment: 1 }])).toEqual([["c1"]]);
    expect(reports([start, { ...next, stepsNotReceived: true }])).toEqual([["c1"], ["c2"]]);
    expect(reports([start, next], true)).toEqual([["c1"]]);
    for (const sequence of [undefined, 0, -1, 1.5]) {
      const [day] = storyOf(player([{ ...start, sequence }, { ...next, sequence }]), []);
      expect(day!.rows).toMatchObject([{ declaredFor: ["c1"] }, { first: 1, last: 1 }, { first: 2 }]);
    }
  });

  it("keeps a report on the first step and a verified break at the same position separate", () => {
    const [day] = storyOf(player([{ inserted: "A", stepsNotReceived: true }], [{ gap: "starts_later", beforeIndex: 1 }]), []);
    expect(day!.rows).toMatchObject([
      { row: "gap", id: "g0" }, { row: "gap", declaredFor: ["c1"], note: expect.stringContaining("izjavljeno") },
      { row: "change", first: 1, last: 1 },
    ]);
  });

  it("shows only the recorded evidence for each range and never labels the gap", () => {
    const [day] = storyOf(player([
      { inserted: "A", evidenceKind: "observed" }, { inserted: "B", evidenceKind: "observed" },
      { inserted: "C" }, { source: "import", inserted: "D", evidenceKind: "imported" },
      { source: "unattributed", inserted: "E" }, { source: "ai-transfer", inserted: "F" },
    ], [{ gap: "resumed", beforeIndex: 4 }]), []);
    expect(day?.rows.map(r => [r.id, "evidence" in r ? r.evidence : "gap"])).toEqual([
      ["c1", "observed"], ["c3", null], ["g0", "gap"], ["c4", "imported"], ["c5", null], ["c6", null],
    ]);
  });

  it("checks a joined identifier step too and keeps the following row aligned", () => {
    const record = player([{ evidenceKind: "observed" }, { source: "import", evidenceKind: "imported" }, { source: "paste", evidenceKind: "observed" }]);
    const document = (i: number) => ({ type: "doc", content: [{ type: "paragraph", attrs: { nodeId: `block-${i}` } }] });
    const joined: Player = {
      ...record, documentAt: document, documentBefore: i => document(i - 1),
      entries: record.entries.map(e => e.entry === "change" && e.change.index === 2 ? { ...e, change: { ...e.change, kind: "structure" } } : e),
      paragraphHistory: id => record.paragraphHistory(id).map(e => e.entry === "change" ? { ...e, before: null, after: "" } : e),
    };
    expect(storyOf(joined, [])[0]?.rows).toMatchObject([{ first: 1, evidence: null }, { first: 2, evidence: "observed" }]);
  });

  it("covers every change once and in order, with each break of the record at its place", () => {
    const days = storyOf(player([{ inserted: "a" }, { inserted: "b" }, { inserted: "c" }], [
      { gap: "starts_later", beforeIndex: 1 }, { gap: "resumed", beforeIndex: 3 }, { gap: "not_resumed", beforeIndex: 4 },
    ]), []);
    expect(days).toHaveLength(1);
    expect(days[0]!.date).toBeNull();
    expect(days[0]!.rows.map((r) => (r.row === "gap" ? "gap" : [r.first, r.last]))).toEqual(["gap", [1, 2], "gap", [3, 3], "gap"]);
    expect(days[0]!.rows.flatMap((r) => (r.row === "gap" ? [r.note] : []))).toEqual([null, messagesHr.replay.gapResumed, messagesHr.replay.gapStoppedNote]);
  });

  it("still shows the break of a record that has no change to show", () => {
    expect(storyOf(player([], [{ gap: "not_resumed", beforeIndex: 1 }]), []).flatMap((d) => d.rows)).toHaveLength(1);
    expect(storyOf(player([]), [])).toEqual([]);
  });

  it("cuts a long text and says when a paragraph is not in the finished work", () => {
    const [row] = storyOf(player([{ source: "paste", inserted: "ogledna riječ ".repeat(60) }]), [])[0]!.rows;
    if (row?.row !== "change") throw new Error("no change");
    expect(row.inserted.length).toBeLessThanOrEqual(STORY_TEXT + 2);
    expect(row.inserted.endsWith(" …")).toBe(true);
    expect(t.place(row)).toBe("Nije u završnoj verziji");
    expect(t.place({ place: { ordinal: 3, chapter: "Uvod" } })).toBe("Odlomak\u00a03, Uvod");
  });
});

it("identifies each changed part without reading unchanged text or inventing a missing cell", () => {
  const work = player([{ cells: [
    { place: "3:1", before: "a1b", after: "a2b" },
    { place: "3:4", before: "izbrisano", after: "" },
    { place: "5:0", before: "", after: "novi podatak" },
  ] }]);
  expect(storyOf(work, [])[0]!.rows).toMatchObject([{
    removed: "Redak 4, stupac 2, 1. Redak 4, stupac 5, izbrisano.",
    inserted: "Redak 4, stupac 2, 2. Redak 6, stupac 1, novi podatak.",
  }]);
});

it("does not describe the end of a session across midnight as the end of its first day", () => {
  const overnight = { ...session(2, 14, 1), startedAt: "2026-10-14T21:59:00.000Z", endedAt: "2026-10-14T22:01:00.000Z" };
  const days = storyOf(player([{ inserted: "A" }, { segment: 1, inserted: "B" }]), [session(1, 14, 0), overnight]);
  expect(days).toHaveLength(1);
  expect(days[0]).toMatchObject({ date: "14. 10. 2026.", overnight: true });
});
