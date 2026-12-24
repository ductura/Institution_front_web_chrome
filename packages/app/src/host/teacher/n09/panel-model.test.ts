import { describe, expect, it } from "vitest";

import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";

import type { SessionSpan } from "./model";
import { changeTexts, excerpt, groupChanges, groupIndexAt, insertedUpTo, lastChars, pinKindOf, wordHere, wordsOf, withBookmark, withoutBookmark } from "./panel-model";
import { groupTitle } from "./PanelChanges";
import type { Histories, SessionPiece } from "./video";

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

  it.each(["unattributed", "keyless-input", "composition", "system-replacement"] as const)("does not call %s typing, nor merge it with typing", (source) => {
    const groups = groupChanges([change(1), change(2, source), change(3, source)], texts, []);
    expect(groups.map((g) => [g.first, g.last, groupTitle(g)])).toEqual([[1, 1, "Utipkavanje"], [2, 3, "Dodavanje teksta"]]);
  });

  it("merges neighbouring typing and deletions but keeps pastes alone", () => {
    const g = groupChanges(changes, texts, []);
    expect(g.map((x) => [x.first, x.last, x.kind])).toEqual([[1, 2, "type"], [3, 3, "type"], [4, 4, "paste"], [5, 5, "type"], [6, 7, "delete"]]);
    expect(g[0]!.inserted).toBe("ab");
    expect(g[4]!.removed).toBe("xy");
  });

  it("does not merge across sessions", () => {
    const g = groupChanges(changes.slice(0, 3), texts, [span(1, 1, 1), span(2, 2, 3)]);
    expect(g.map((x) => [x.first, x.last, x.session])).toEqual([[1, 1, 1], [2, 2, 2], [3, 3, 2]]);
  });

  it("finds the group of a change by position", () => {
    const g = groupChanges(changes, texts, []);
    expect(groupIndexAt(g, 2)).toBe(0);
    expect(groupIndexAt(g, 4)).toBe(2);
    expect(groupIndexAt(g, 7)).toBe(4);
    expect(groupIndexAt(g, 99)).toBe(-1);
    expect(groupIndexAt(g, null)).toBe(-1);
  });

  it("grows a typed group as the replay writes", () => {
    const g = groupChanges(changes, texts, []);
    expect(insertedUpTo(g[0]!, 1, texts)).toBe("a");
    expect(insertedUpTo(g[0]!, 2, texts)).toBe("ab");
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

  it("cuts a long text from the front or the back", () => {
    expect(lastChars("abcdef", 3)).toBe("…def");
    expect(lastChars("abc", 3)).toBe("abc");
    expect(excerpt("abcdef", 3)).toBe("abc…");
  });
});

describe("wordsOf", () => {
  const piece = (kind: SessionPiece["kind"], t: string, ends: [number, number][], apart = false): SessionPiece =>
    ({ kind, text: t, ends, apart, first: ends[0]?.[0] ?? 1, last: ends[ends.length - 1]?.[0] ?? 1 }) as unknown as SessionPiece;

  it("cuts words with the changes that wrote them and starts a row where a paragraph is apart", () => {
    const out = wordsOf(2, [piece("text", "ab cd", [[1, 3], [2, 5]]), piece("paste", "xy", [[3, 2]], true)]);
    expect(out.total).toBe(3);
    expect(out.rows).toHaveLength(2);
    expect(out.rows[0]!.map((w) => [w.text, w.first, w.last])).toEqual([["ab", 1, 1], ["cd", 2, 2]]);
    expect(out.rows[1]![0]).toMatchObject({ text: "xy", kind: "paste", last: 3 });
    expect(wordHere(out.rows[0]![1]!, 2)).toBe(true);
    expect(wordHere(out.rows[0]![1]!, 3)).toBe(false);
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
