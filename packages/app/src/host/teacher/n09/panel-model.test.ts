import { describe, expect, it } from "vitest";

import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";

import type { SessionSpan } from "./model";
import { brief, changeTexts, excerpt, groupChanges, groupIndexAt, pinKindOf, withBookmark, withoutBookmark } from "./panel-model";
import { groupTitle } from "./PanelChanges";
import type { Histories } from "./video";

type C = Pick<ReplayPlayerChange, "index" | "kind" | "source" | "blockIds">;
const change = (index: number, source: C["source"] = "editor", blockIds = ["a"]): C => ({ index, kind: "insert", source, blockIds });
const span = (number: number, first: number, last: number): SessionSpan => ({ number, first, last, startedAt: "", endedAt: "" }) as SessionSpan;
const text = (removed: string, inserted: string) => ({ removed, inserted });

describe("pinKindOf", () => {
  it("names a change by what it did", () => {
    expect(pinKindOf(change(1, "paste"), text("", "x"))).toBe("paste");
    expect(pinKindOf(change(1, "paste"), text("y", "x"))).toBe("replace");
    expect(pinKindOf(change(1), text("y", ""))).toBe("delete");
    expect(pinKindOf(change(1), text("y", "x"))).toBe("replace");
    expect(pinKindOf(change(1), text("", "x"))).toBe("type");
    expect(pinKindOf(change(1), undefined)).toBe("format");
  });
});

describe("groupChanges", () => {
  const texts = new Map([[1, text("", "a")], [2, text("", "b")], [3, text("", "c")], [4, text("", "pasted")], [5, text("", "d")], [6, text("x", "")], [7, text("y", "")]]);
  const changes = [change(1), change(2), change(3, "editor", ["b"]), change(4, "paste", ["b"]), change(5, "editor", ["b"]), change(6, "editor", ["b"]), change(7, "editor", ["b"])];

  it("does not label a restore or an accepted suggestion as neighbouring typing", () => {
    const groups = groupChanges([
      change(1),
      { ...change(2), restore: { revision: 7, restoredFromRevision: 3 } },
      { ...change(3), suggestion: { beforeRevision: 7, authorRole: "teacher" } },
      change(4),
    ], texts, []);
    expect(groups.map((g) => [g.first, g.last])).toEqual([[1, 1], [2, 2], [3, 3], [4, 4]]);
    expect(groups[1]!.annotation).toMatch(/3.*7/);
    expect(groups[2]!.annotation).toContain("prijedlog nastavnika");
  });

  it("keeps overlapping annotations together and leaves adjacent ordinary changes separate", () => {
    const groups = groupChanges([
      change(1),
      { ...change(2), restore: { revision: 8, restoredFromRevision: 3 }, suggestion: { beforeRevision: 7, authorRole: "teacher" } },
      change(3),
    ], texts, []);
    expect(groups.map((g) => [g.first, g.last])).toEqual([[1, 1], [2, 2], [3, 3]]);
    expect(groups[1]!.annotation).toContain("Vraćena verzija 3 kao verzija 8");
    expect(groups[1]!.annotation).toContain("Prihvaćen prijedlog nastavnika");
    expect(groups[0]!.annotation).toBeUndefined();
    expect(groups[2]!.annotation).toBeUndefined();
  });

  // ED-POB-102: a click between two blocks opens an empty line. Student and teacher read the same list.
  it("calls a change without letters formatting, never text put in, and counts no letter of it", () => {
    const groups = groupChanges([change(1), { ...change(8, "unattributed"), kind: "structure" }, change(9)], new Map([[1, text("", "a")], [8, text("", "")], [9, text("", "b")]]), []);
    expect(groups.map((g) => [g.first, g.kind, g.untyped, groupTitle(g), g.inserted])).toEqual([
      [1, "type", undefined, "Upisano u Ducturi", "a"], [8, "format", undefined, "Oblikovanje", ""], [9, "type", undefined, "Upisano u Ducturi", "b"],
    ]);
  });

  it.each(["unattributed", "keyless-input", "composition", "system-replacement"] as const)("does not call %s typing, nor merge it with typing", (source) => {
    const groups = groupChanges([change(1), change(2, source), change(3, source)], texts, []);
    expect(groups.map((g) => [g.first, g.last, groupTitle(g)])).toEqual([[1, 1, "Upisano u Ducturi"], [2, 3, "Dodavanje teksta"]]);
  });

  // R-139: a fix by a tool is recorded with no source observed, so it is never shown as the student's own edit.
  it("names a change with no source observed apart from the student's own edits, and never merges the two", () => {
    const own = new Map([[1, text("a", "b")], [2, text("c", "d")], [3, text("e", "")], [4, text("f", "")]]);
    const groups = groupChanges([change(1), change(2, "unattributed"), change(3, "unattributed"), change(4)], own, []);
    expect(groups.map((g) => [g.first, g.last, g.kind, groupTitle(g)])).toEqual([
      [1, 1, "replace", "Izmjena"], [2, 2, "replace", "Izmjena, izvor nije opažen"],
      [3, 3, "delete", "Izmjena, izvor nije opažen"], [4, 4, "delete", "Brisanje"],
    ]);
  });

  it("merges neighbouring typing and deletions but keeps pastes alone", () => {
    const g = groupChanges(changes, texts, []);
    expect(g.map((x) => [x.first, x.last, x.kind])).toEqual([[1, 2, "type"], [3, 3, "type"], [4, 4, "paste"], [5, 5, "type"], [6, 7, "delete"]]);
    expect(g[0]!.inserted).toBe("ab");
    expect(g[4]!.removed).toBe("xy");
  });

  it("keeps recorded segment, source and evidence boundaries even within one session", () => {
    const run: ReplayPlayerChange[] = [1, 2, 3, 4, 5].map(index => ({
      ...change(index, index < 4 ? "keyless-input" : "composition"),
      segment: index < 3 ? 0 : 1, evidenceKind: index < 5 ? "observed" : "imported",
    }));
    for (const spans of [[], [span(1, 1, 5)]]) {
      const groups = groupChanges(run, texts, spans);
      expect(groups.map(g => [g.first, g.last, g.inserted])).toEqual([[1, 2, "ab"], [3, 3, "c"], [4, 4, "pasted"], [5, 5, "d"]]);
    }
  });

  it("does not group edits by the first paragraph alone", () => {
    const run = [change(1), change(2, "editor", ["a", "b"]), change(3)];
    expect(groupChanges(run, texts, []).map(g => g.first)).toEqual([1, 2, 3]);
  });

  it("does not let Studio continuations hide a submission, a separate row or an attribution", () => {
    const run: ReplayPlayerChange[] = [1, 2, 3, 4, 5].map(index => ({
      ...change(index, "unattributed"), segment: 0, studio: index === 1 ? "insert" : "continuation",
    }));
    run[3]!.suggestion = { beforeRevision: 3, authorRole: "teacher" };
    const groups = groupChanges(run, texts, [], new Set([3]), new Map([[1, 1]]));
    expect(groups.map(g => [g.first, g.last])).toEqual([[1, 1], [2, 2], [3, 3], [4, 4], [5, 5]]);
    expect(groups[3]?.annotation).toContain("prijedlog nastavnika");
  });

  it("does not merge across sessions", () => {
    const g = groupChanges(changes.slice(0, 3), texts, [span(1, 1, 1), span(2, 2, 3)]);
    expect(g.map((x) => [x.first, x.last, x.session])).toEqual([[1, 1, 1], [2, 2, 2], [3, 3, 2]]);
  });

  it("ends an entry where a submitted version ends, and loses, doubles or moves no change by it", () => {
    const run = Array.from({ length: 12 }, (_, i) => change(i + 1));
    const typed = new Map(run.map((c) => [c.index, c.index % 5 === 0 ? text("x", "") : text("", String.fromCharCode(96 + c.index))]));
    const spans = [span(1, 1, 7), span(2, 8, 12)];
    const plain = groupChanges(run, typed, spans);
    // Inside a run of typing, on its last change, on a deletion, at a session's end and at the end of the work.
    const ends = new Map([[2, 1], [4, 2], [5, 3], [7, 4], [12, 5]]);
    const groups = groupChanges(run, typed, spans, undefined, ends);
    const steps = (of: typeof groups) => of.flatMap((g) => Array.from({ length: g.last - g.first + 1 }, (_, i) => [g.first + i, g.kind, g.blockId, g.session]));
    expect(steps(groups).map(([index]) => index)).toEqual(run.map((c) => c.index));
    // Each change keeps its kind, its paragraph and its session, and the words stay whole and in order.
    expect(steps(groups)).toEqual(steps(plain));
    for (const key of ["inserted", "removed"] as const) expect(groups.map((g) => g[key]).join("")).toBe(plain.map((g) => g[key]).join(""));
    for (const index of ends.keys()) expect(groups.filter((g) => g.last === index)).toHaveLength(1);
    // The only new break is the one inside the run of typing; without versions nothing is broken.
    expect(groups).toHaveLength(plain.length + 1);
    expect(groupChanges(run, typed, spans, undefined, new Map())).toEqual(plain);
  });

  it("finds the group of a change by position", () => {
    const g = groupChanges(changes, texts, []);
    expect(groupIndexAt(g, 2)).toBe(0);
    expect(groupIndexAt(g, 4)).toBe(2);
    expect(groupIndexAt(g, 7)).toBe(4);
    expect(groupIndexAt(g, 99)).toBe(-1);
    expect(groupIndexAt(g, null)).toBe(-1);
  });
});

describe("texts", () => {
  it("sums what each change took out and put in over the paragraphs it touched", () => {
    const histories: Histories = new Map([
      ["a", [{ entry: "change", index: 1, removed: "x", inserted: "y" }]],
      ["b", [{ entry: "change", index: 1, removed: "", inserted: "z" }]],
    ] as never);
    expect(changeTexts(histories).get(1)).toEqual({ removed: "x", inserted: "yz" });
  });

  it("cuts a long text at the end", () => {
    expect(excerpt("abcdef", 3)).toBe("abc…");
    expect(brief("prva druga treća", 12)).toBe("prva druga …");
    expect(brief(" prva druga ", 12)).toBe("prva druga");
    expect(brief("abcdef", 3)).toBe("abc …");
  });
});

describe("bookmarks", () => {
  it("keeps a sorted set and ignores change zero", () => {
    expect(withBookmark([3, 9], 5)).toEqual([3, 5, 9]);
    expect(withBookmark([3], 3)).toEqual([3]);
    expect(withBookmark([3], 0)).toEqual([3]);
    expect(withoutBookmark([3, 5], 3)).toEqual([5]);
    expect(withoutBookmark([3], 4)).toEqual([3]);
  });
});
