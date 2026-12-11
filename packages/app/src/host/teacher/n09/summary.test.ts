// ED-REPRODUKCIJA-VIDEO C: the facts beside the sheet. Synthetic histories and nodes: invented filler text only.
import { describe, expect, it } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { DocumentNodeV3 } from "@/domain/document";

import { n09Messages as m } from "./messages.hr";
import { markFacts } from "./summary";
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
    expect(markFacts(paste!, histories, [node("a", true), node("b", false)])).toEqual({ kind: "paste", chars: [...LONG].length, paragraphs: 1, cited: "yes", later: 2 });
    expect(markFacts(paste!, histories, [node("a", false)])).toMatchObject({ cited: "no" });
  });

  it("says the paragraph is not in the finished work, not that it lacks a citation, when it is gone", () => {
    expect(markFacts(paste!, histories, [node("b", true)])).toMatchObject({ cited: "gone" });
    expect(m.eventCited("gone", false)).toBe("Odlomak nije u završnoj verziji.");
    expect(m.eventCited("no", false)).toBe("U završnoj verziji odlomka nije naveden izvor.");
  });

  it("counts the paragraphs of a mark over two, and words them in the plural", () => {
    const two = new Map<string, ParagraphHistoryEntry[]>([["a", [change(5, "paste", "", "Prvi.")]], ["b", [change(5, "paste", "", "Drugi."), change(8, "editor", "", "x")]]]);
    const [mark] = marksOf(two);
    expect(markFacts(mark!, two, [node("b", false)])).toMatchObject({ paragraphs: 2, cited: "no", later: 1 });
    expect(m.eventLater(1, true)).toBe("Ti odlomci su poslije mijenjani još 1 put.");
    expect(m.eventLater(0, false)).toBe("Odlomak poslije nije mijenjan.");
    expect(m.eventCited("gone", true)).toBe("Ti odlomci nisu u završnoj verziji.");
  });

  it("names a drop apart from a paste, and a paragraph left alone after it", () => {
    expect(markFacts(drop!, new Map([["b", [change(3, "drop", "", "Povučeno.")]]]), [node("b", false)])).toEqual({ kind: "drop", chars: 9, paragraphs: 1, cited: "no", later: 0 });
  });

  it("names a deletion of many characters", () => {
    const del = marksOf(histories).find((x) => x.kind === "delete")!;
    expect(markFacts(del, histories, [])).toMatchObject({ kind: "delete", chars: [...LONG].length, later: 0 });
  });
});
