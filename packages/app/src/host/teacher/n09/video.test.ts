// ED-REPRODUKCIJA-VIDEO: the marks of the track and the steps of playback. Synthetic histories: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

import { n09Messages as m } from "./messages.hr";
import { advance, bigPastes, bigPiece, cutAt, DELETE_MARK_CHARS, hasRailKind, historiesOf, markPercent, marksOf, packMarks, playFrom, railMarksOf, excerptOf, REPLACE_MARK_CHARS, sessionPieces, sessionShare } from "./video";

type Source = Extract<ParagraphHistoryEntry, { entry: "change" }>["source"];
const change = (index: number, source: Source, before: string | null, after: string | null, removed: string, inserted: string): ParagraphHistoryEntry =>
  ({ entry: "change", index, kind: removed !== "" && inserted === "" ? "delete" : "insert", source, before, after, removed, inserted });

const LONG = "Izmišljena rečenica koja je dulja od praga.";

describe("sessionPieces", () => {
  const short = (p: ReturnType<typeof sessionPieces>) => p.map((x) => (x.kind === "gap" ? [x.kind, x.gap, x.first] : [x.kind, x.text, x.first, x.last, x.apart]));

  it("joins typing into words, keeps what was taken out and what was pasted apart, white space made single", () => {
    const pieces = sessionPieces(new Map([["a", [
      change(1, "editor", "", "P", "", "P"),
      change(2, "editor", "P", "Prvi  red", "", "rvi  red"),
      change(3, "editor", "Prvi red", "Prvi", " red", ""),
      change(4, "paste", "Prvi", `Prvi${LONG}`, "", LONG),
    ]]]), [], 1, 4);
    expect(short(pieces)).toEqual([
      ["text", "Prvi red", 1, 2, false],
      ["delete", " red", 3, 3, false],
      ["paste", LONG, 4, 4, false],
    ]);
  });

  it("puts a replacement's removed words before its new ones, and marks a piece in another paragraph", () => {
    const pieces = sessionPieces(new Map([
      ["a", [change(1, "editor", "staro", "novo", "staro", "novo")]],
      ["b", [change(2, "editor", "", "Drugi", "", "Drugi")]],
    ]), [], 1, 2);
    expect(short(pieces)).toEqual([
      ["delete", "staro", 1, 1, false],
      ["text", "novo", 1, 1, false],
      ["text", "Drugi", 2, 2, true],
    ]);
  });

  it("keeps only the session's changes, puts the record's gaps where they fall and leaves out white space taken out", () => {
    const pieces = sessionPieces(new Map([["a", [
      change(1, "editor", "", "Van", "", "Van"),
      change(2, "editor", "Van", "Van ", "", " "),
      change(3, "editor", "Van ", "Van", " ", ""),
      change(4, "editor", "Van", "Van tu", "", " tu"),
    ]]]), [{ gap: "resumed", beforeIndex: 4 }, { gap: "not_resumed", beforeIndex: 9 }], 2, 4);
    expect(short(pieces)).toEqual([
      ["text", " ", 2, 2, false],
      ["gap", "resumed", 4],
      ["text", " tu", 4, 4, false],
    ]);
  });

  it("is empty for an empty record", () => {
    expect(sessionPieces(new Map(), [], 1, 0)).toEqual([]);
  });
});

describe("cutAt", () => {
  const [piece] = sessionPieces(new Map([["a", [
    change(1, "editor", "", "Prvi", "", "Prvi"),
    change(2, "editor", "Prvi", "Prvi ", "", " "),
    change(3, "editor", "Prvi ", "Prvi  red", "", " red"),
  ]]]), [], 1, 3);
  const cut = (n: number) => (piece !== undefined && piece.kind !== "gap" ? cutAt(piece, n) : null);

  it("splits a piece into the words passed, the words of the change shown and the words ahead, one space where two met", () => {
    expect(cut(2)).toEqual({ done: "Prvi", now: " ", ahead: "red" });
    expect(cut(3)).toEqual({ done: "Prvi ", now: "red", ahead: "" });
  });

  it("is all ahead before the piece and all done after it", () => {
    expect(cut(0)).toEqual({ done: "", now: "", ahead: "Prvi red" });
    expect(cut(9)).toEqual({ done: "Prvi red", now: "", ahead: "" });
  });
});

describe("bigPiece", () => {
  const marks = marksOf(new Map([["a", [
    change(1, "paste", "", "kratko", "", "kratko"),
    change(2, "paste", "kratko", "x".repeat(200), "", "x".repeat(200)),
    change(3, "editor", "x".repeat(206), "", "x".repeat(206), ""),
  ]]]));

  it("is large when the piece is a paste of more characters than the threshold given", () => {
    const big = bigPastes(marks, 199);
    expect([...big]).toEqual([2]);
    expect(bigPiece([[1, 6]], big)).toBe(false);
    expect(bigPiece([[2, 200]], big)).toBe(true);
  });

  it("leaves a small paste beside a large one unmarked: each paste is its own piece", () => {
    const histories = new Map([["a", [
      change(1, "paste", "", "kratko", "", "kratko"),
      change(2, "paste", "kratko", "x".repeat(200), "", "x".repeat(200)),
    ]]]);
    const big = bigPastes(marksOf(histories), 199);
    const pastes = sessionPieces(histories, [], 1, 2).filter((p) => p.kind === "paste");
    expect(pastes.map((p) => [p.first, p.last])).toEqual([[1, 1], [2, 2]]);
    expect(pastes.map((p) => p.kind === "paste" && bigPiece(p.ends, big))).toEqual([false, true]);
  });

  it("draws the line where the summary does: a paste of exactly the threshold is not large, and a deletion never is", () => {
    expect([...bigPastes(marks, 200)]).toEqual([]);
    expect([...bigPastes(marks, 5)]).toEqual([1, 2]);
  });

  it("never takes a drop for a large paste, whatever its size: the summary counts pastes only", () => {
    const histories = new Map([["a", [
      change(1, "drop", "", "y".repeat(300), "", "y".repeat(300)),
      change(2, "paste", "y".repeat(300), "y".repeat(300) + "x".repeat(200), "", "x".repeat(200)),
    ]]]);
    const dropped = marksOf(histories);
    expect(dropped.map((mark) => [mark.index, mark.kind, mark.source, mark.chars])).toEqual([[1, "paste", "drop", 300], [2, "paste", "paste", 200]]);
    const big = bigPastes(dropped, 199);
    expect([...big]).toEqual([2]);
    const pieces = sessionPieces(histories, [], 1, 2).filter((p) => p.kind === "paste");
    expect(pieces.map((p) => p.kind === "paste" && bigPiece(p.ends, big))).toEqual([false, true]);
  });

  it("has no large paste when no threshold was read", () => {
    expect([...bigPastes(marks, null)]).toEqual([]);
  });
});

describe("sessionShare", () => {
  it("runs from 0 before a session to 1 at its last change", () => {
    expect(sessionShare(5, 8, 3)).toBe(0);
    expect(sessionShare(5, 8, 6)).toBe(0.5);
    expect(sessionShare(5, 8, 20)).toBe(1);
  });
});

describe("marksOf", () => {
  it("marks every paste and drop, and a deletion of many characters, in change order", () => {
    const marks = marksOf(new Map([
      ["a", [
        change(1, "editor", "", "I", "", "I"),
        change(2, "paste", "I", `I${LONG}`, "", LONG),
        change(4, "editor", `I${LONG}`, "I", LONG, ""),
      ]],
      ["b", [change(3, "drop", "", "Povučeno.", "", "Povučeno.")]],
    ]));
    expect(marks.map((x) => [x.index, x.kind, x.chars, x.blockIds])).toEqual([
      [2, "paste", [...LONG].length, ["a"]],
      [3, "paste", 9, ["b"]],
      [4, "delete", [...LONG].length, ["a"]],
    ]);
  });

  it("leaves out typing, a small deletion and a replacement that puts back as much as it took", () => {
    const short = "x".repeat(DELETE_MARK_CHARS - 1);
    const marks = marksOf(new Map([["a", [
      change(1, "editor", short, "", short, ""),
      change(2, "editor", LONG, LONG.toUpperCase(), LONG, LONG.toUpperCase()),
      change(3, "paste", "a", "", "a", ""),
    ]]]));
    expect(marks).toEqual([]);
  });

  it("counts one paste over two paragraphs once, with both paragraphs", () => {
    const marks = marksOf(new Map([
      ["a", [change(5, "paste", "", "Prvi.", "", "Prvi.")]],
      ["b", [change(5, "paste", null, "Drugi.", "", "Drugi.")]],
    ]));
    expect(marks).toEqual([{ index: 5, kind: "paste", chars: 11, source: "paste", blockIds: ["a", "b"] }]);
  });
});

describe("historiesOf", () => {
  it("reads the history of each touched paragraph once", () => {
    const asked: string[] = [];
    const out = historiesOf([{ blockIds: ["a"] }, { blockIds: ["a", "b"] }], (id) => { asked.push(id); return []; });
    expect(asked).toEqual(["a", "b"]);
    expect([...out.keys()]).toEqual(["a", "b"]);
  });
});

describe("advance", () => {
  const steps = [1, 2, 3, 4, 5, 6];
  it("moves the given number of keys, at least one, never past the end", () => {
    expect(advance(steps, 0, 3, null)).toBe(3);
    expect(advance(steps, 0, 0, null)).toBe(1);
    expect(advance(steps, 4, 9, null)).toBe(5);
    expect(advance(steps, 5, 2, null)).toBe(5);
  });
  it("stops on the next mark when pausing at marks, and leaves a mark it starts on", () => {
    expect(advance(steps, 0, 5, new Set([3]))).toBe(2);
    expect(advance(steps, 2, 5, new Set([3]))).toBe(5);
  });
});

describe("playFrom", () => {
  const steps = [3, 5, 8];
  it("starts from the last step at or before the change shown", () => {
    expect(playFrom(steps, 5)).toBe(1);
    expect(playFrom(steps, 6)).toBe(1);
    expect(playFrom(steps, 9)).toBe(2);
  });
  it("starts before the first step when the change shown is before it, so the first step (a mark too) is not skipped", () => {
    expect(playFrom(steps, 1)).toBe(-1);
    expect(steps[advance(steps, playFrom(steps, 1), 1, null)]).toBe(3);
    expect(steps[advance(steps, playFrom(steps, 1), 1, new Set([3]))]).toBe(3);
  });
});

describe("markPercent", () => {
  it("places a mark by its step, and none off the steps", () => {
    expect(markPercent([1, 2, 3, 4, 5], 3)).toBe(50);
    expect(markPercent([1, 2, 3, 4, 5], 1)).toBe(0);
    expect(markPercent([7], 7)).toBe(0);
    expect(markPercent([1, 2], 9)).toBeNull();
  });
});

describe("mark words", () => {
  it("names a mark by its change and characters, never by a judgement", () => {
    expect(m.markPaste(12, m.chars(340))).toBe("Zalijepljeno, promjena 12, 340 znakova");
    expect(m.markDelete(40, m.chars(52))).toBe("Veće brisanje, promjena 40, 52 znaka");
    expect(m.chars(21)).toBe("21 znak");
  });
});

describe("railMarksOf: the three kinds of mark on the rail", () => {
  const histories = new Map([["a", [
    change(1, "paste", "", "kratko", "", "kratko"),
    change(2, "editor", "kratko", "x", "k".repeat(DELETE_MARK_CHARS + 1), ""),
    change(3, "editor", "x", "novo", "star", "novo"),
    change(4, "editor", "novo", "novoa", "", "a"),
    change(5, "editor", "novoa", "novza", "o", "z"),
    change(6, "paste", "no", "Izmišljeno", "no", "Izmišljeno"),
  ]]]);

  it("keeps paste and deletion as marksOf has them and derives a replacement from a typed change that removes and inserts", () => {
    expect(railMarksOf(histories).map((mark) => [mark.index, mark.kind])).toEqual([[1, "paste"], [2, "delete"], [3, "replace"], [6, "paste"]]);
    expect(marksOf(histories).map((mark) => mark.kind)).toEqual(["paste", "delete", "paste"]);
  });

  it("leaves out plain typing and a correction shorter than the least replacement", () => {
    const kinds = railMarksOf(histories).map((mark) => mark.index);
    expect(kinds).not.toContain(4);
    expect(kinds).not.toContain(5);
    expect(REPLACE_MARK_CHARS).toBeGreaterThan(1);
  });

  it("a replacement counts the larger side's characters", () => {
    expect(railMarksOf(histories).find((mark) => mark.kind === "replace")!.chars).toBe(4);
  });

  it("gives the text a change took out and put in, cut to a length", () => {
    expect(excerptOf(histories, 3)).toEqual({ removed: "star", inserted: "novo" });
    expect(excerptOf(histories, 1, 3)).toEqual({ removed: "", inserted: "kra…" });
    expect(excerptOf(histories, 99)).toEqual({ removed: "", inserted: "" });
  });

  it("marks every annotated step, keeps overlap, and does not attribute the neighbouring ordinary edit", () => {
    const suggestion = { beforeRevision: 7, authorRole: "teacher" as const };
    const restore = { revision: 8, restoredFromRevision: 3 };
    const marked = new Map([["a", [
      change(1, "editor", "", "x", "", "x"),
      { ...change(2, "editor", "x", "xy", "", "y"), suggestion },
      { ...change(3, "editor", "xy", "xy", "", ""), suggestion, restore },
      change(4, "editor", "xy", "xyz", "", "z"),
    ]]]);
    const marks = railMarksOf(marked, [{ index: 5, source: "unattributed", restore }]);
    expect(marks.map((mark) => mark.index)).toEqual([2, 3, 5]);
    expect(marks[1]).toMatchObject({ restore, suggestion });
    expect(marks.filter((mark) => hasRailKind(mark, "restore")).map((mark) => mark.index)).toEqual([3, 5]);
    expect(marks.filter((mark) => hasRailKind(mark, "suggestion")).map((mark) => mark.index)).toEqual([2, 3]);
    expect(marksOf(marked)).toEqual([]);
  });
});

describe("packMarks: close marks grouped by the width there is", () => {
  const at = (...xs: number[]) => xs.map((x, i) => ({ at: x, index: i + 1 }));

  it("puts marks closer than the size into one pack at their middle, and the others apart", () => {
    const packs = packMarks(at(0.1, 0.11, 0.5, 0.9), 1000, 38);
    expect(packs.map((p) => p.entries.map((e) => e.index))).toEqual([[1, 2], [3], [4]]);
    expect(packs[0]!.x).toBe(105);
  });

  it("keeps every mark reachable in exactly one pack, whatever the width", () => {
    const points = at(0, 0.01, 0.02, 0.03, 0.5, 0.51, 1);
    for (const width of [60, 300, 980]) {
      expect(packMarks(points, width, 38).flatMap((p) => p.entries.map((e) => e.index)).sort()).toEqual([1, 2, 3, 4, 5, 6, 7]);
    }
    expect(packMarks(points, 300, 38).length).toBeGreaterThan(packMarks(points, 980, 38).length - 1);
  });

  it("groups on a narrow track more than on a wide one, and sorts by place", () => {
    expect(packMarks(at(0.9, 0.1), 1000, 38).map((p) => p.entries[0]!.index)).toEqual([2, 1]);
    expect(packMarks(at(0.1, 0.13), 1000, 38)).toHaveLength(1);
    expect(packMarks(at(0.1, 0.13), 2000, 38)).toHaveLength(2);
    expect(packMarks([], 1000, 38)).toEqual([]);
  });
});
