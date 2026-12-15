// ED-REPRODUKCIJA-VIDEO B: where pasted characters are, and how a paragraph is cut for the shown change. Invented text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";

import { blockPieces, originsAt, originsBefore, type Origin } from "./sheet";

type Source = Extract<ParagraphHistoryEntry, { entry: "change" }>["source"];
const change = (index: number, source: Source, before: string | null, after: string | null): ParagraphHistoryEntry =>
  ({ entry: "change", index, kind: "insert", source, before, after, removed: "", inserted: "" });

const T: Origin = "typed";
const P: Origin = "pasted";
const HISTORY = [
  change(1, "editor", null, "ab"),
  change(2, "paste", "ab", "aXYb"),
  change(3, "editor", "aXYb", "aXYbc"),
  change(4, "editor", "aXYbc", "aYbc"),
];

describe("originsAt", () => {
  it("follows pasted characters through later changes", () => {
    expect(originsAt(HISTORY, 1, "ab")).toEqual([T, T]);
    expect(originsAt(HISTORY, 2, "aXYb")).toEqual([T, P, P, T]);
    expect(originsAt(HISTORY, 3, "aXYbc")).toEqual([T, P, P, T, T]);
    expect(originsAt(HISTORY, 4, "aYbc")).toEqual([T, P, T, T]);
  });

  it("counts a drop as pasted", () => {
    expect(originsAt([change(1, "drop", "", "zz")], 1, "zz")).toEqual([P, P]);
  });

  it("starts again as typed where the record does not follow the text", () => {
    expect(originsAt([change(1, "paste", "", "xy"), change(5, "editor", "other", "other!")], 5, "other!")).toEqual([T, T, T, T, T, T]);
  });

  it("says nothing when the history does not end in the text shown", () => {
    expect(originsAt(HISTORY, 2, "something else")).toBeNull();
    expect(originsAt([change(1, "paste", "", "xy"), change(2, "editor", "xy", null)], 2, "")).toBeNull();
  });

  it("does not carry pasted origins over a gap even when the checkpoint has identical paragraph text", () => {
    const history: ParagraphHistoryEntry[] = [change(1, "paste", "", "xy"), { entry: "gap", gap: "resumed", beforeIndex: 2 }, change(2, "editor", "xy", "xy!")];
    expect(originsAt(history, 1, "xy")).toEqual([P, P]);
    expect(originsBefore(history, 2, "xy")).toBeNull();
    expect(originsAt(history, 2, "xy!")).toEqual([T, T, T]);
    expect(originsBefore(HISTORY, 3, "aXYb")).toEqual([T, P, P, T]);
  });
});

describe("blockPieces", () => {
  it("cuts the text where pasted text begins and ends, with no caret when no change is shown", () => {
    expect(blockPieces(["aXYb"], null, [T, P, P, T])).toEqual([[
      { kind: "plain", text: "a", pasted: false }, { kind: "plain", text: "XY", pasted: true }, { kind: "plain", text: "b", pasted: false },
    ]]);
  });

  it("marks the paste being shown and puts the caret after it", () => {
    expect(blockPieces(["aXYb"], { start: 1, removed: "", inserted: "XY" }, [T, P, P, T])).toEqual([[
      { kind: "plain", text: "a", pasted: false }, { kind: "inserted", text: "XY", pasted: true }, { kind: "caret" },
      { kind: "plain", text: "b", pasted: false },
    ]]);
  });

  it("strikes through what a deletion took out and puts the caret after it", () => {
    expect(blockPieces(["ab"], { start: 1, removed: "uklonjeno", inserted: "" }, null)).toEqual([[
      { kind: "plain", text: "a", pasted: false }, { kind: "removed", text: "uklonjeno", pasted: false }, { kind: "caret" },
      { kind: "plain", text: "b", pasted: false },
    ]]);
  });

  it("counts characters across texts and skips inline atoms", () => {
    const pieces = blockPieces(["ab", null, "cd"], { start: 3, removed: "", inserted: "d" }, [T, T, T, P]);
    expect(pieces[1]).toBeNull();
    expect(pieces[2]).toEqual([{ kind: "plain", text: "c", pasted: false }, { kind: "inserted", text: "d", pasted: true }, { kind: "caret" }]);
  });
});

it("keeps the edges of a large paste without passing each character as an argument", () => {
  const block = "ž😀".repeat(90000);
  const origins = originsAt([change(1, "paste", "ab", "a" + block + "b")], 1, "a" + block + "b");
  expect(origins?.length).toBe(180002);
  expect(origins?.slice(0, 2)).toEqual([T, P]);
  expect(origins?.slice(-2)).toEqual([P, T]);
});
