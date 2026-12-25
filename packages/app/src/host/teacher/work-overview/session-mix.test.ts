// The words per session and kind. Synthetic histories: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry, ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";

import { ownersAfter, segmentWords, sessionMixes } from "./session-mix";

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
  const sessions = [
    { number: 1, firstIndex: 0, lastIndex: 0, startedAt: "2026-11-02T10:00:00.000Z", endedAt: "2026-11-02T10:30:00.000Z" },
    { number: 2, firstIndex: 1, lastIndex: 1, startedAt: "2026-11-03T10:00:00.000Z", endedAt: "2026-11-03T10:30:00.000Z" },
    { number: 3, firstIndex: 2, lastIndex: 2, startedAt: "2026-11-04T10:00:00.000Z", endedAt: "2026-11-04T10:30:00.000Z" },
  ];
  const mixes = sessionMixes({ entries, paragraphHistory: (id) => history.get(id) ?? [] }, sessions);

  it("gives each session its words by the replay's kinds, and leaves out one with no change", () => {
    expect([...mixes.keys()]).toEqual([`${sessions[0]!.startedAt}#0`, `${sessions[2]!.startedAt}#0`]);
    expect(mixes.get(`${sessions[0]!.startedAt}#0`)).toEqual({ added: { type: 2, replace: 0, suggestion: 0, paste: 1, other: 0 }, removed: 0 });
  });

  it("counts what came and went in one segment as neither, whatever kind took it out", () => {
    expect(mixes.get(`${sessions[2]!.startedAt}#0`)).toEqual({ added: { type: 0, replace: 0, suggestion: 0, paste: 0, other: 0 }, removed: 1 });
  });

  it("tells two sessions of the same minute apart, also when the first holds no change", () => {
    const same = sessions.map((s) => ({ ...s, startedAt: sessions[0]!.startedAt }));
    const read = sessionMixes({ entries, paragraphHistory: (id) => history.get(id) ?? [] }, same);
    expect([...read.keys()]).toEqual([`${same[0]!.startedAt}#0`, `${same[0]!.startedAt}#2`]);
  });
});
