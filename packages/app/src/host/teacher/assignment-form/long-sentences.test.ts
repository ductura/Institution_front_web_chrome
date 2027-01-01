// GR-82: what counts as a long sentence. Every text is invented.
import { describe, expect, it } from "vitest";

import { LONG_SENTENCE_WORDS, longSentences } from "./long-sentences";

const words = (n: number, start = "Opišite") => [start, ...Array.from({ length: n - 1 }, (_, i) => `riječ${i}`)].join(" ");

describe("long sentences", () => {
  it("says nothing for empty text or a sentence at the limit", () => {
    expect(longSentences("")).toBeNull();
    expect(longSentences(`${words(LONG_SENTENCE_WORDS)}.`)).toBeNull();
    expect(longSentences(`${words(LONG_SENTENCE_WORDS)} – .`)).toBeNull();
  });

  it("counts the longer ones and names the opening of the first", () => {
    const text = `Kratko. ${words(31)}! ${words(40, "Usporedite")}?`;
    expect(longSentences(text)).toEqual({ count: 2, first: "Opišite riječ0 riječ1 riječ2 riječ3 riječ4" });
  });

  it("treats each line of a list and each sentence separately", () => {
    expect(longSentences(`- ${words(20)}\n- ${words(20)}`)).toBeNull();
    expect(longSentences(`${words(20)}. ${words(20)}.`)).toBeNull();
    expect(longSentences(`Vrijednost 3.5 ${words(31)}`)?.count).toBe(1);
  });
});
