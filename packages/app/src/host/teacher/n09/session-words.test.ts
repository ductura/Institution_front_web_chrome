// The words of the "Riječi" tab: each a whole one, and one word written in more than one go is counted once. Invented filler text.
import { describe, expect, it } from "vitest";

import { wordHere, wordPlace } from "./panel-model";
import { sessionWords } from "./session-words";
import type { ChangedParagraph } from "./whole-word";

type Step = { text: string; block?: string; source?: "typed" | "paste"; studio?: "insert" };

/** A record as the texts its paragraphs had after each change. */
function record(steps: Step[], start: Record<string, string> = {}) {
  const texts = new Map(Object.entries(start));
  const paragraphs = new Map<number, ChangedParagraph[]>();
  const changes = steps.map(({ text, block = "a", source = "typed", studio }, i) => {
    paragraphs.set(i + 1, [{ blockId: block, before: texts.get(block) ?? "", after: text }]);
    texts.set(block, text);
    return { index: i + 1, source, ...(studio === undefined ? {} : { studio }) };
  });
  return (first = 1, last = steps.length, session: number | null = 1) => sessionWords(session, first, last, changes as never, paragraphs);
}
/** Every state of a text while it is typed key by key onto `before`. */
const keys = (before: string, typed: string, rest = ""): Step[] => [...typed].map((_, i) => ({ text: before + typed.slice(0, i + 1) + rest }));
const listed = (out: ReturnType<typeof sessionWords>) => out.rows.flat().map((w) => [w.text, w.kind, w.first, w.last]);

describe("sessionWords", () => {
  it("reads neighbouring keys as words, each with the changes that wrote it", () => {
    const out = record(keys("", "Prva rečenica"))();
    expect(listed(out)).toEqual([["Prva", "text", 1, 4], ["rečenica", "text", 6, 13]]);
    expect([out.total, out.count]).toEqual([2, 2]);
  });

  it("shows the whole word a letter went into, and does not count that word again", () => {
    const steps: Step[] = [...keys("", "odluk"), { text: "Rok", block: "b" }, { text: "odluku" }];
    const out = record(steps)();
    expect(listed(out)).toEqual([["odluk", "text", 1, 5], ["Rok", "text", 6, 6], ["odluku", "text", 7, 7]]);
    expect(out.rows).toHaveLength(3);
    expect([out.total, out.count]).toEqual([3, 2]);
    // The same across two sessions: each lists what it wrote, the word is counted in the one that began it.
    const read = record([...keys("", "odl"), ...keys("odl", "uku")]);
    expect([read(1, 3, 1), read(4, 6, 2)].map((o) => [listed(o)[0]![0], o.count])).toEqual([["odl", 1], ["odluku", 0]]);
  });

  it("names a word taken out letter by letter once, and the one written on from what was left as a new one", () => {
    const steps: Step[] = [{ text: "nova rasprav" }, { text: "nova raspra" }, { text: "nova raspravu" }];
    const out = record(steps, { a: "nova rasprave" })();
    expect(listed(out)).toEqual([["rasprave", "delete", 1, 2], ["raspravu", "text", 3, 3]]);
    expect([out.total, out.count]).toEqual([2, 2]);
  });

  it("puts what one change took out before what it put in", () => {
    const out = record([{ text: "stara misao" }], { a: "nova misao" })();
    expect(listed(out)).toEqual([["nova", "delete", 1, 1], ["stara", "text", 1, 1]]);
  });

  it("does not list a word that only got a space inside or beside it", () => {
    expect(record([{ text: "ako bi " }], { a: "ako bi" })().rows).toEqual([]);
    expect(record([{ text: "ako bi" }], { a: "akobi" })().rows).toEqual([]);
  });

  it("keeps a paste, the Studio and typing apart, and a new row for every paragraph", () => {
    const steps: Step[] = [{ text: "ab" }, { text: "ab cd ef", source: "paste" }, { text: "Iz Studija", block: "b", studio: "insert" }];
    const out = record(steps)();
    expect(listed(out)).toEqual([["ab", "text", 1, 1], ["cd", "paste", 2, 2], ["ef", "paste", 2, 2], ["Iz", "studio", 3, 3], ["Studija", "studio", 3, 3]]);
    expect(out.rows.map((row) => row.length)).toEqual([3, 2]);
  });

  it("gives a word to the change that wrote it where a letter repeats, and never cuts a character in two", () => {
    // "dobra druga": the "d" of "dobra " may be read before or after it; the word taken is the one between the two others.
    expect(listed(record([{ text: "dobra druga" }], { a: "druga" })())).toEqual([["dobra", "text", 1, 1]]);
    expect(listed(record([{ text: "a 😁" }], { a: "a 😀" })())).toEqual([["😀", "delete", 1, 1], ["😁", "text", 1, 1]]);
  });

  it("says which word the replay stands in, over the sessions", () => {
    const read = record([...keys("", "ab"), ...keys("ab", " cd"), { text: "xy", block: "b", source: "paste" }, { text: "" , block: "c" }, { text: "ef", block: "c" }]);
    const out = read(1, 6, 1);
    const later = read(7, 8, 2);
    expect(wordHere(out.rows[0]![1]!, 4)).toBe(true);
    expect(wordHere(out.rows[0]![1]!, 6)).toBe(false);
    expect([1, 2, 3, 5, 6, 7, 8, 9].map((n) => wordPlace([out, later], n))).toEqual([0, 0, 0, 1, 2, 2, 3, 3]);
  });
});
