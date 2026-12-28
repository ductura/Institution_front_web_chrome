import { describe, expect, it } from "vitest";

import { findLiteral, isSearchableText, MAX_SEARCH_TEXT_LENGTH } from "./find-literal";

/**
 * DAN-507 (M5.10-P02, contract #1091 c.6587093852): literal search over one
 * run of text, the string side of the input classes. Synthetic text only.
 */

const at = (text: string, query: string, matchCase = true) =>
  findLiteral(text, { text: query, matchCase }).map(({ from, to }) => [from, to]);

describe("findLiteral, whole word", () => {
  const whole = (text: string, query: string, matchCase = true) =>
    findLiteral(text, { text: query, matchCase, wholeWord: true }).map(({ from, to }) => [from, to]);
  it("skips matches inside a longer word", () => {
    expect(whole("rad radi rad.", "rad")).toEqual([[0, 3], [9, 12]]);
    expect(whole("zarad rad", "rad")).toEqual([[6, 9]]);
  });
  it("treats Croatian letters, digits and underscore as word characters", () => {
    expect(whole("čas časovi", "čas")).toEqual([[0, 3]]);
    expect(whole("rad2 rad_ rad", "rad")).toEqual([[10, 13]]);
    expect(whole("šrad rad", "rad")).toEqual([[5, 8]]);
  });
  it("finds a later whole word after a rejected one", () => {
    expect(whole("radrad rad", "rad")).toEqual([[7, 10]]);
  });
  it("does not change a search without the option", () => {
    expect(at("radi", "rad")).toEqual([[0, 3]]);
  });
});

describe("findLiteral, wildcards (ED-POB-134)", () => {
  const wild = (text: string, query: string, extra: { matchCase?: boolean; wholeWord?: boolean; ignoreDiacritics?: boolean } = {}) =>
    findLiteral(text, { text: query, matchCase: false, wildcards: true, ...extra }).map(({ from, to }) => text.slice(from, to));

  it("takes the rest of a word for *, and never the next word", () => {
    expect(wild("Istraživanje, istraživač i istraga.", "istraživ*")).toEqual(["Istraživanje", "istraživač"]);
    expect(wild("rad radovi", "rad*")).toEqual(["rad", "radovi"]);
    expect(wild("pisanje i čitanje", "*anje")).toEqual(["pisanje", "čitanje"]);
    expect(wild("dva rada, tri rada", "dva r*")).toEqual(["dva rada"]);
  });
  it("takes one letter or digit for ?", () => {
    expect(wild("kuća kuha ku a", "ku?a")).toEqual(["kuća", "kuha"]);
    expect(wild("H1, H2 i H", "H?")).toEqual(["H1", "H2"]);
  });
  it("works with the other options, and * and ? stay plain signs without it", () => {
    expect(wild("Čaše i case", "ca?e", { ignoreDiacritics: true })).toEqual(["Čaše", "case"]);
    expect(wild("podrad rada", "rad*", { wholeWord: true })).toEqual(["rada"]);
    expect(wild("Rad rad", "r*", { matchCase: true })).toEqual(["rad"]);
    expect(at("Zašto? 2*3", "?")).toEqual([[5, 6]]);
  });
  it("finds nothing for a query of wildcards alone, and stays quick on a long text without spaces", () => {
    expect(wild("rad", "*")).toEqual([]);
    expect(wild("rad", "?? *")).toEqual([]);
    expect(wild("a".repeat(20_000), "a*a*a*b")).toEqual([]);
  });
});

describe("findLiteral, diacritics ignored", () => {
  const loose = (text: string, query: string, extra: { matchCase?: boolean; wholeWord?: boolean } = {}) =>
    findLiteral(text, { text: query, matchCase: false, ignoreDiacritics: true, ...extra }).map(({ from, to }) => text.slice(from, to));

  it("finds Croatian letters by their base letter, both ways", () => {
    expect(loose("Čaša, casa i ćaša", "casa")).toEqual(["Čaša", "casa", "ćaša"]);
    expect(loose("zakljucak", "Zaključak")).toEqual(["zakljucak"]);
    expect(loose("Đak i đon", "d")).toEqual(["Đ", "đ"]);
    expect(loose("djak", "đak")).toEqual([]);
  });
  it("still respects the case and whole word options", () => {
    expect(loose("Čas cas", "cas", { matchCase: true })).toEqual(["cas"]);
    expect(loose("čas časovi", "cas", { wholeWord: true })).toEqual(["čas"]);
  });
  it("covers the marks of a decomposed letter and keeps the word whole", () => {
    const text = "c\u030Cas i c\u030C".normalize("NFD");
    expect(loose(text, "cas")).toEqual(["c\u030Cas"]);
    expect(loose(text, "c")).toEqual(["c\u030C", "c\u030C"]);
    expect(loose(text, "as", { wholeWord: true })).toEqual([]);
  });
  it("finds nothing for a mark alone and never cuts a character", () => {
    expect(loose("čas", "\u030C")).toEqual([]);
    expect(loose("😀č", "c")).toEqual(["č"]);
  });
  it("leaves the marks of other scripts alone", () => {
    expect(loose("が", "か")).toEqual([]);
  });
  it("tells the letters apart without the option", () => {
    expect(findLiteral("čas", { text: "cas", matchCase: false })).toEqual([]);
  });
});

describe("findLiteral", () => {
  it.each([
    // K1 empty query: never a match, never a loop.
    ["K1", "abc", "", true, []],
    // K2 no match.
    ["K2", "abc", "x", true, []],
    // K3 one match.
    ["K3", "izmisljeni tekst", "tekst", true, [[11, 16]]],
    // K4 several, left to right.
    ["K4", "ab ab ab", "ab", true, [[0, 2], [3, 5], [6, 8]]],
    // K5 overlaps: non-overlapping, leftmost first.
    ["K5 aaa", "aaa", "aa", true, [[0, 2]]],
    ["K5 aaaa", "aaaa", "aa", true, [[0, 2], [2, 4]]],
    // K10 a pattern is literal text.
    ["K10 .*", "a.*b axb", "a.*b", true, [[0, 4]]],
    ["K10 (a+)+$", "x(a+)+$", "(a+)+$", true, [[1, 7]]],
    ["K10 [", "a[b", "[", true, [[1, 2]]],
    ["K10 \\", "a\\b", "\\", true, [[1, 2]]],
    // K11 letter case.
    ["K11 case on", "Čaša čaša", "čaša", true, [[5, 9]]],
    ["K11 case off", "Čaša čaša ČAŠA", "čaša", false, [[0, 4], [5, 9], [10, 14]]],
    ["K11 ǅ", "ǄǅǆDž", "ǆ", false, [[0, 1], [1, 2], [2, 3]]],
    // İ lowercases to two code units: it is kept as it is, so the offsets hold.
    ["K11 İ", "İi", "i", false, [[1, 2]]],
    ["K11 İ itself", "İi", "İ", false, [[0, 1]]],
    // K12 surrogate pairs: a match never cuts one.
    ["K12 emoji", "a😀b😀", "😀", true, [[1, 3], [4, 6]]],
    ["K12 half", "a😀b", "\uDE00", true, []],
  ] as const)("%s", (_name, text, query, matchCase, expected) => {
    expect(at(text, query, matchCase)).toEqual(expected);
  });

  it("K10: a pattern that would backtrack is literal and fast on a long text", () => {
    const text = "a".repeat(200_000) + "!";
    const started = performance.now();
    expect(at(text, "(a+)+$")).toEqual([]);
    expect(at(text, "a".repeat(199) + "b")).toEqual([]);
    expect(performance.now() - started).toBeLessThan(2_000);
  });

  it("K13: a query that cannot be stored or typed finds nothing", () => {
    for (const query of ["\uD800", "a\u0000", "a\nb", "a\tb", "a\u2028", "\u0085", "x".repeat(MAX_SEARCH_TEXT_LENGTH + 1)]) {
      expect(at(`izmisljeno ${query} izmisljeno`, query)).toEqual([]);
    }
  });
});

describe("isSearchableText", () => {
  it.each([
    ["", true],
    ["obična riječ", true],
    ["😀", true],
    ["x".repeat(MAX_SEARCH_TEXT_LENGTH), true],
    ["x".repeat(MAX_SEARCH_TEXT_LENGTH + 1), false],
    ["\uD800", false],
    ["a\uDC00b", false],
    ["\u0000", false],
    ["a\nb", false],
    ["a\rb", false],
    ["a\tb", false],
    ["\u007F", false],
    ["\u0085", false],
    ["\u2028", false],
    ["\u2029", false],
  ])("%j → %s", (text, expected) => {
    expect(isSearchableText(text)).toBe(expected);
  });
});
