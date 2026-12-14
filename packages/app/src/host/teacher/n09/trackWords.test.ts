import { describe, expect, it } from "vitest";
import { trackWords } from "./trackWords";
import type { SessionPiece } from "./video";

const part = (text: string, n: number, kind: "text" | "paste" | "delete" = "text", apart = false): SessionPiece =>
  ({ kind, text, first: n, last: n, apart, ends: [[n, text.length]] });

describe("trackWords", () => {
  it("joins typing across changes and uses the end of each word, including repeated text", () => {
    expect(trackWords([
      part("Či", 1),
      { kind: "text", text: "tam. Čitam. Što?", apart: false, first: 2, last: 5, ends: [[2, 4], [3, 5], [4, 11], [5, 16]] },
    ])).toEqual([
      { text: "Čitam.", change: 2, sentence: 1 },
      { text: "Čitam.", change: 4, sentence: 2 },
      { text: "Što?", change: 5, sentence: 3 },
    ]);
  });

  it("keeps paragraphs and record gaps apart, including the last gap", () => {
    expect(trackWords([
      part("Naslov", 1), part("red", 2, "text", true),
      { kind: "gap", first: 3, last: 3, gap: "resumed", apart: false },
      part("dalje", 3), { kind: "gap", first: 4, last: 4, gap: "not_resumed", apart: false },
    ])).toEqual([
      { text: "Naslov", change: 1, sentence: 1 },
      { text: "red", change: 2, sentence: 2 },
      { text: "", change: 3, sentence: 3, gap: true },
      { text: "dalje", change: 3, sentence: 3 },
      { text: "", change: 4, sentence: 4, gap: true },
    ]);
  });

  it("keeps pasted words distinct and omits removal deltas without rewriting earlier insertions", () => {
    expect(trackWords([part("a", 1), part("b c", 2, "paste"), part("d", 3), part("a", 4, "delete"), part("e", 4)])).toEqual([
      { text: "a", change: 1, sentence: 1 },
      { text: "b", change: 2, sentence: 1, paste: true },
      { text: "c", change: 2, sentence: 1, paste: true },
      { text: "d", change: 3, sentence: 1 },
      { text: "e", change: 4, sentence: 2 },
    ]);
    expect(trackWords([part(" ", 1), part("a", 2, "delete")])).toEqual([]);
  });
});
