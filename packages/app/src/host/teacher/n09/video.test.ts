// ED-REPRODUKCIJA-VIDEO: the marks of the track and the steps of playback. Synthetic histories: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

import { n09Messages as m } from "./messages.hr";
import { advance, DELETE_MARK_CHARS, historiesOf, markPercent, markSize, marksOf, playFrom } from "./video";

type Source = Extract<ParagraphHistoryEntry, { entry: "change" }>["source"];
const change = (index: number, source: Source, before: string | null, after: string | null, removed: string, inserted: string): ParagraphHistoryEntry =>
  ({ entry: "change", index, kind: removed !== "" && inserted === "" ? "delete" : "insert", source, before, after, removed, inserted });

const LONG = "Izmišljena rečenica koja je dulja od praga.";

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

describe("markSize", () => {
  it("grows with the characters that came in at once, between 12 and 28 pixels", () => {
    expect(markSize(1)).toBe(12);
    expect(markSize(20)).toBe(12);
    expect(markSize(80)).toBe(18);
    expect(markSize(320)).toBe(24);
    expect(markSize(100000)).toBe(28);
    expect(markSize(200)).toBeGreaterThan(markSize(100));
  });
});
