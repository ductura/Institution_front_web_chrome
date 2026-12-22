import { describe, expect, it } from "vitest";

import { editOf } from "@/components/replay/replay-view";

import { blockPieces } from "./sheet";
import { changedParagraphs, groupWords, lastWords, wholeWords } from "./whole-word";
import type { Histories } from "./video";

/** The mark of the change from `before` to `after`: the text before it, what it took out, what it put in, the text after it. */
function mark(before: string, after: string) {
  const words = wholeWords(after, editOf(before, after, after)!);
  const chars = [...after];
  const end = words.start + [...words.inserted].length;
  return [chars.slice(0, words.start).join(""), words.removed, words.inserted, chars.slice(end).join("")];
}

describe("wholeWords", () => {
  it.each([
    ["a letter at the end of a word, before a full stop", "Izlazak je odluk.", "Izlazak je odluku.", ["Izlazak je ", "", "odluku", "."]],
    ["a letter inside a word", "Izlazk na izbore", "Izlazak na izbore", ["", "", "Izlazak", " na izbore"]],
    ["the letters č, ć, đ, š and ž", "Mladi će češe đačke žeje šaati.", "Mladi će češe đačke žeje šaptati.", ["Mladi će češe đačke žeje ", "", "šaptati", "."]],
    ["a letter written as two characters", "rijec\u030C", "rijec\u030Ci", ["", "", "rijec\u030Ci", ""]],
    ["a word with a hyphen", "društveno-političk rad", "društveno-politički rad", ["", "", "društveno-politički", " rad"]],
    ["the hyphen of a word", "društvenopolitički rad", "društveno-politički rad", ["", "", "društveno-politički", " rad"]],
    ["a year", "Rujan 202. godine", "Rujan 2026. godine", ["Rujan ", "", "2026", ". godine"]],
    ["one word for another with letters in common", "Slab odaziv", "Slabiji odaziv", ["", "", "Slabiji", " odaziv"]],
    ["a word changed in its middle", "nova odluka.", "nova odlika.", ["nova ", "odluka", "odlika", "."]],
    ["a change over several words", "prva druga treća", "prvi drugi treća", ["", "prva druga", "prvi drugi", " treća"]],
    ["a word added between two others with the same first letter", "stara druga", "stara dobra druga", ["stara ", "", "dobra ", "druga"]],
    ["a space that parts a word in two", "ovajrad je", "ovaj rad je", ["", "", "ovaj rad", " je"]],
  ])("covers %s", (_, before, after, expected) => { expect(mark(before, after)).toEqual(expected); });

  it.each([
    ["punctuation after a word", "Odluka je", "Odluka, je", ["Odluka", "", ",", " je"]],
    ["a hyphen between two spaces", "rad  dva", "rad - dva", ["rad ", "", "-", " dva"]],
    ["a new word at the end", "Prva", "Prva druga", ["Prva", "", " druga", ""]],
    ["a whole word taken out", "prva druga treća", "prva treća", ["prva ", "druga ", "", "treća"]],
    ["a whole text", "", "Prva druga.", ["", "", "Prva druga.", ""]],
  ])("adds nothing to %s", (_, before, after, expected) => { expect(mark(before, after)).toEqual(expected); });

  it("takes out the word a letter was deleted from, and says what is left of it", () => {
    expect(mark("Nova odluku.", "Nova odluk.")).toEqual(["Nova ", "odluku", "", "odluk."]);
    expect(wholeWords("Nova odluk.", editOf("Nova odluku.", "Nova odluk.", "Nova odluk.")!)).toMatchObject({ removed: "odluku", left: "odluk" });
    expect(wholeWords("prva treća", editOf("prva druga treća", "prva treća", "prva treća")!).left).toBe("");
  });

  it("gives the text before the change back from what it shows", () => {
    for (const [before, after] of [["Slab odaziv", "Slabiji odaziv"], ["prva druga", "prvi drugi"], ["odluku.", "odluk."], ["ab", "aab"], ["", "a"], ["a-b", "a"]] as const) {
      const w = wholeWords(after, editOf(before, after, after)!);
      const chars = [...after];
      const now = w.inserted !== "" ? w.inserted : w.left;
      expect(chars.slice(w.start, w.start + [...now].length).join("")).toBe(now);
      if (w.removed !== "") expect(chars.slice(0, w.start).join("") + w.removed + chars.slice(w.start + [...now].length).join("")).toBe(before);
    }
  });

  it("changes nothing where the change has no text", () => {
    expect(wholeWords("Prva druga", { start: 2, removed: "", inserted: "" })).toEqual({ start: 2, removed: "", inserted: "", left: "" });
  });
});

describe("the caret of a widened mark", () => {
  const drawn = (texts: string[], before: string) => {
    const after = texts.join("");
    return blockPieces(texts, wholeWords(after, editOf(before, after, after)!), null)
      .map((pieces) => pieces!.map((p) => (p.kind === "caret" ? "|" : p.kind === "plain" ? p.text : `${p.kind === "inserted" ? "+" : "-"}${p.text}`)));
  };
  it("stays where the change ended, inside the marked word", () => {
    expect(drawn(["Izlazak na"], "Izlazk na")).toEqual([["+Izlaza", "|", "+k", " na"]]);
    expect(drawn(["odluku."], "odluk.")).toEqual([["+odluku", "|", "."]]);
    expect(drawn(["odluk."], "odluku.")).toEqual([["-odluku", "odluk", "|", "."]]);
  });
  it("is drawn once when the word runs over two texts", () => {
    expect(drawn(["Izla", "zak na"], "Izlazk na")).toEqual([["+Izla"], ["+za", "|", "+k", " na"]]);
  });
});

describe("groupWords", () => {
  /** A paragraph's history from its texts, one change for each step to the next one. */
  const paragraphs = (...texts: [string, string[], number?][]) => changedParagraphs(new Map(texts.map(([id, steps, first = 1]) =>
    [id, steps.slice(1).map((after, i) => ({ entry: "change", index: first + i, before: steps[i], after, removed: "x", inserted: "x" }))])) as never as Histories);

  it("reads letters typed one after another as one word, as far as the replay has come", () => {
    const list = paragraphs(["a", ["Nova odl", "Nova odlu", "Nova odluk", "Nova odluka"]]);
    expect(groupWords({ first: 1, last: 3 }, 1, list).inserted).toBe("odlu");
    expect(groupWords({ first: 1, last: 3 }, 3, list)).toEqual({ removed: "", inserted: "odluka", left: "" });
  });

  it("reads letters taken out backwards in the order of the word", () => {
    expect(groupWords({ first: 1, last: 3 }, 3, paragraphs(["a", ["Nova riječ", "Nova rije", "Nova rij", "Nova ri"]])))
      .toEqual({ removed: "riječ", inserted: "", left: "ri" });
  });

  it("keeps places of one paragraph apart, without the text between them", () => {
    expect(groupWords({ first: 1, last: 2 }, 2, paragraphs(["a", ["prv dugi tekst drug", "prva dugi tekst drug", "prva dugi tekst druga"]])).inserted).toBe("prva … druga");
  });

  it("never joins a word over the border of a paragraph", () => {
    expect(groupWords({ first: 1, last: 1 }, 1, paragraphs(["a", ["kra", "kraj"]], ["b", ["očetak", "početak"]])).inserted).toBe("kraj početak");
  });

  it("does not join over a gap of the record", () => {
    const list = new Map([[1, [{ blockId: "a", before: "ri", after: "rij" }]], [2, [{ blockId: "a", before: "druga ri", after: "druga rij" }]]]);
    expect(groupWords({ first: 1, last: 2 }, 2, list).inserted).toBe("rij … rij");
  });
});

it("cuts the beginning of a long text between two words", () => {
  expect(lastWords("prva druga treća", 9)).toBe("… treća");
  expect(lastWords("prva druga", 10)).toBe("prva druga");
});