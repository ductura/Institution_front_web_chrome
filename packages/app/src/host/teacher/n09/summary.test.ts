// ED-REPRODUKCIJA-VIDEO C: the facts beside the sheet. Synthetic histories and nodes: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { DocumentNodeV3 } from "@/domain/document";

import { markFacts, totalsAt, writingMinutes } from "./summary";
import { marksOf } from "./video";

type Source = Extract<ParagraphHistoryEntry, { entry: "change" }>["source"];
const change = (index: number, source: Source, removed: string, inserted: string): ParagraphHistoryEntry =>
  ({ entry: "change", index, kind: removed !== "" && inserted === "" ? "delete" : "insert", source, before: null, after: null, removed, inserted });
// Only the fields the facts read: the node's id and whether a child carries a source.
const node = (id: string, cited: boolean): DocumentNodeV3 =>
  ({ id, children: cited ? [{ type: "text", text: "a" }, { type: "citation", sourceId: "s1" }] : [{ type: "text", text: "a" }] }) as unknown as DocumentNodeV3;

const LONG = "Izmišljena rečenica koja je dulja od praga.";
const histories = new Map<string, ParagraphHistoryEntry[]>([
  ["a", [change(1, "editor", "", "Ab"), change(2, "paste", "", LONG), change(5, "editor", "", "c"), change(7, "editor", "", "d")]],
  ["b", [change(3, "drop", "", "Povučeno."), change(6, "editor", LONG, "")]],
]);

describe("markFacts", () => {
  const [paste, drop] = marksOf(histories);

  it("names a paste, its characters, the later changes of its paragraph and whether it cites", () => {
    expect(markFacts(paste!, histories, [node("a", true), node("b", false)])).toEqual({ kind: "paste", chars: [...LONG].length, cited: true, later: 2 });
    expect(markFacts(paste!, histories, [node("a", false)])).toMatchObject({ cited: false });
  });

  it("names a drop apart from a paste, and a paragraph left alone after it", () => {
    expect(markFacts(drop!, new Map([["b", [change(3, "drop", "", "Povučeno.")]]]), [])).toEqual({ kind: "drop", chars: 9, cited: false, later: 0 });
  });

  it("names a deletion of many characters", () => {
    const del = marksOf(histories).find((x) => x.kind === "delete")!;
    expect(markFacts(del, histories, [])).toMatchObject({ kind: "delete", chars: [...LONG].length, later: 0 });
  });
});

describe("totalsAt", () => {
  it("adds up the typed and the pasted characters up to the change shown", () => {
    expect(totalsAt(histories, 1)).toEqual({ typed: 2, pasted: 0 });
    expect(totalsAt(histories, 3)).toEqual({ typed: 2, pasted: [...LONG].length + 9 });
    expect(totalsAt(histories, 7)).toEqual({ typed: 4, pasted: [...LONG].length + 9 });
  });
});

describe("writingMinutes", () => {
  it("adds the sessions' minutes, a session under a minute adding none", () => {
    const spans = [{ n: 1 }, { n: 2 }, { n: 3 }] as unknown as Parameters<typeof writingMinutes>[0];
    const minutes = [41, null, 28];
    expect(writingMinutes(spans, (s) => minutes[(s as unknown as { n: number }).n - 1]!)).toBe(69);
  });
});
