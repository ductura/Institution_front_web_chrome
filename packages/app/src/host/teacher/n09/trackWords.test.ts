import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { describe, expect, it } from "vitest";
import { trackWords } from "./trackWords";

function add(index: number, before: string, inserted: string, removed = ""): ParagraphHistoryEntry {
  return { entry: "change", kind: "insert", source: "paste", index, before, after: before.slice(0, before.length - removed.length) + inserted, removed, inserted };
}
const words = (entries: ParagraphHistoryEntry[], first = 1) => trackWords(new Map([["a", entries]]), first, 20);

describe("session words", () => {
  it("joins split inputs and links repeated words to distinct recorded changes", () => {
    const row = words([add(1, "", "Či"), add(2, "Či", "tam. "), add(3, "Čitam. ", "Čitam. Što?")]);
    expect(row.map(w => [w.text, w.change])).toEqual([["Čitam.", 2], ["Čitam.", 3], ["Što?", 3]]);
    expect(row[0]?.source?.range.from).not.toBe(row[1]?.source?.range.from);
  });
  it("keeps paragraph and gap boundaries including the last gap", () => {
    const row = trackWords(new Map<string, ParagraphHistoryEntry[]>([
      ["b", [add(2, "", "Red")]],
      ["a", [add(1, "", "Naslov"), {entry:"gap",beforeIndex:3,gap:"resumed"}, add(3,"Novo ","dalje"), {entry:"gap",beforeIndex:4,gap:"not_resumed"}]],
    ]), 1, 4);
    expect(row.map(w => w.gap ? w.change : w.text)).toEqual(["Naslov","Red",3,"dalje",4]);
  });
  it("keeps individual paste targets and excludes removed drafts and unchanged earlier words", () => {
    const history = [add(1, "", "Prije. "), add(2, "Prije. ", "Prvo "), add(3, "Prije. Prvo ", "dugo."), add(4, "Prije. Prvo dugo.", "kratko.", "dugo.")];
    const row = words(history, 2);
    expect(row.map(w => [w.text, w.change])).toEqual([["Prvo", 2], ["kratko.", 4]]);
    expect(row[1]?.source?.history).toBe(history);
    expect(words([add(1, "", "A"), add(2,"A","","A")])).toEqual([]);
  });
});

it("seeks to the edit that joined or split words, also across sessions", () => {
  const join: ParagraphHistoryEntry = {entry:"change", kind:"delete", index:2, source:"paste", before:"ne radim", after:"neradim", removed:" ", inserted:""};
  const split: ParagraphHistoryEntry = {...join, kind:"insert", index:3, before:"neradim", after:"ne radim", removed:"", inserted:" "};
  for (const first of [1, 2]) {
    const row = words([add(1, "", "ne radim"), join], first);
    expect(row.map(w => [w.text,w.change])).toEqual([["neradim",2]]);
  }
  expect(words([split], 3).map(w => [w.text,w.change])).toEqual([["ne",3],["radim",3]]);
});
