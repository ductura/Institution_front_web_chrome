// The words per session and kind. Synthetic histories: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry, ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";

import { ownersAfter, segmentSpans, segmentWords, sessionMixes } from "./session-mix";

type Entry = Extract<ParagraphHistoryEntry, { entry: "change" }>;
const edit = (index: number, before: string | null, after: string | null, removed: string, inserted: string, more: Partial<Entry> = {}): Entry =>
  ({ entry: "change", index, kind: "insert", source: "editor", before, after, removed, inserted, ...more });

describe("ownersAfter", () => {
  it("marks only the characters the edit put in", () => {
    expect(ownersAfter("ab", "axb", "..", "t")).toBe(".t.");
    expect(ownersAfter("axb", "ab", ".t.", "r")).toBe("..");
    expect(ownersAfter("stara", "nova", ".....", "r")).toBe("rrr.");
  });
});

describe("segmentWords", () => {
  const at = (was: string, now: string, owners: string) => segmentWords([{ was, now, owners }]);

  it("gives a word to the part that wrote most of its new characters", () => {
    expect(at("", "riba more", "ttttttppp").added).toMatchObject({ type: 1, paste: 1 });
  });

  it("counts a word that moved to another paragraph as neither", () => {
    expect(segmentWords([{ was: "prvi drugi", now: "prvi", owners: "...." }, { was: "", now: "drugi", owners: "rrrrr" }]))
      .toEqual({ added: { type: 0, replace: 0, suggestion: 0, paste: 0, other: 0 }, removed: 0 });
  });

  it("counts the new one of two equal words", () => {
    expect(at("more", "more i more", "ppppttt....").added).toMatchObject({ paste: 1, type: 1 });
  });

  it("reads a word as the server does: a hyphen or an apostrophe keeps it one", () => {
    expect(at("", "e-pošta tzv.-ne", "t".repeat(15)).added.type).toBe(3);
  });
});

describe("sessionMixes", () => {
  const history = new Map<string, Entry[]>([["a", [
    edit(1, null, "jedan dva", "", "jedan dva"),
    edit(2, "jedan dva", "jedan dva tri četiri pet", "", " tri četiri pet", { source: "paste" }),
    edit(3, "jedan dva tri četiri pet", "jedan dva tri", " četiri pet", ""),
    edit(4, "jedan dva tri", "jedan dva šest", "tri", "šest"),
    edit(5, "jedan dva šest", "jedan dva šest sedam", "", " sedam", { suggestion: { beforeRevision: 3, authorRole: "teacher" } as Entry["suggestion"] }),
    edit(6, "jedan dva šest sedam", "jedan dva šest sedam osam", "", " osam", { source: "keyless-input" }),
    edit(7, "jedan dva šest sedam osam", "jedan dva", " šest sedam osam", "", { restore: { revision: 9, restoredFromRevision: 1 } as Entry["restore"] }),
  ]]]);
  const entries = history.get("a")!.map((e): ReplayPlayerEntry => {
    const change: ReplayPlayerChange = { index: e.index, kind: e.kind, source: e.source, evidenceKind: "observed", blockIds: ["a"], segment: e.index < 4 ? 0 : 2,
      ...(e.suggestion && { suggestion: e.suggestion }), ...(e.restore && { restore: e.restore }) };
    return { entry: "change", change };
  });
  const day = (n: number, from: string, to: string) => ({ from: `2026-11-0${n}T${from}:00.000Z`, to: `2026-11-0${n}T${to}:00.000Z` });
  const segments = [day(2, "10:00", "10:30"), day(3, "10:00", "10:30"), day(4, "10:00", "10:30")];
  const player = { entries, paragraphHistory: (id: string) => history.get(id) ?? [] };
  const mixes = sessionMixes(player, segments, segments);
  const first = { added: { type: 2, replace: 0, suggestion: 0, paste: 1, other: 0 }, removed: 0, first: 1 };
  const last = { added: { type: 0, replace: 0, suggestion: 0, paste: 0, other: 0 }, removed: 1, first: 4 };

  it("gives each session its words by the replay's kinds, and leaves out one with no change", () => {
    expect([...mixes]).toEqual([[`${segments[0]!.from}#0`, first], [`${segments[2]!.from}#0`, last]]);
  });

  it("counts what came and went in one segment as neither, whatever kind took it out", () => {
    expect(mixes.get(`${segments[2]!.from}#0`)).toEqual(last);
  });

  it("goes by the minutes of the segments: a session may begin before the first change, and hold several segments", () => {
    const wide = [day(2, "09:50", "11:00"), { from: segments[1]!.from, to: segments[2]!.to }];
    expect([...sessionMixes(player, segments, wide)]).toEqual([[`${wide[0]!.from}#0`, first], [`${wide[1]!.from}#0`, last]]);
  });

  it("gives a segment written after the summary was read to no session", () => {
    expect([...sessionMixes(player, segments, segments.slice(0, 2)).keys()]).toEqual([`${segments[0]!.from}#0`]);
  });

  it("reads the minutes of a segment from its verified text", () => {
    expect(segmentSpans([JSON.stringify({ observedStartedAt: segments[0]!.from, observedEndedAt: segments[0]!.to })])).toEqual([segments[0]]);
  });
});
