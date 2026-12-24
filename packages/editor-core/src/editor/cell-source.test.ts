import { describe, expect, it } from "vitest";

import { completesCell, putsIn, removesOnePart } from "./cell-source";

// ED-CELIJA-PODRIJETLO: what an event may explain in one cell. Invented texts.
describe("putsIn", () => {
  it.each([
    ["", "a", "a", 0], ["ab", "abc", "c", 0], ["ab", "xab", "x", 0], ["aa", "aaa", "a", 0],
    // Over chosen letters: one continuous part goes away.
    ["ab cd", "ab x", "x", 0], ["abc", "x", "x", 0], ["xa", "x", "x", 0],
    // The document trims the edges.
    ["ab", "ab riječ", " riječ ", 0], ["ab", "riječab", " riječ", 0],
    // Chosen letters replaced by a space at the end.
    ["ab cd", "ab", " ", 0],
    // Typed spaces come with the next text, up to as many as are known.
    ["ab", "ab x", "x", 1], ["ab", "ab x", "x", 2], ["ab", "ab  x", "x", 2], ["ab", "ab riječ", "riječ", 1],
  ])("%j to %j is %j with %i known spaces", (old, now, data, spaces) => expect(putsIn(old, now, data, spaces)).toBe(true));

  it.each([
    ["ab", "ab x", "x", 0], ["ab", "ab  x", "x", 1], ["ab", "abxy", "x", 0], ["ab", "abx", "y", 0], ["ab", "abx", "", 0],
    // Text the document refused before stays in the cell and comes with the letter.
    ["ab", "abZALIx", "x", 0],
    // Two parts changed.
    ["abcd", "xbc", "x", 0], ["ab cd", "xcdy", "x", 0],
    // Known spaces stand only at the end of the cell.
    ["abcd", "ab xcd", "x", 1],
    // Lost edge spaces only at the edges.
    ["abcd", "abxcd", " x", 0],
  ])("%j to %j is not %j with %i known spaces", (old, now, data, spaces) => expect(putsIn(old, now, data, spaces)).toBe(false));
});

it("removesOnePart takes one continuous part and nothing new", () => {
  expect(removesOnePart("ab c", "ab")).toBe(true);
  expect(removesOnePart("abcd", "ad")).toBe(true);
  expect(removesOnePart("aaa", "aa")).toBe(true);
  expect(removesOnePart("abc", "")).toBe(true);
  expect(removesOnePart("abcde", "ace")).toBe(false);
  expect(removesOnePart("abc", "abx")).toBe(false);
  expect(removesOnePart("abc", "abc")).toBe(false);
});

it("completesCell takes the part of a composition or a suggestion that changed, where it reads as the whole", () => {
  expect(completesCell("rijec", "riječ", "riječ", 0)).toBe(true);
  expect(completesCell("ab ri", "ab rij", "rij", 0)).toBe(true);
  expect(completesCell("ab", "ab に", "に", 1)).toBe(true);
  expect(completesCell("ab", "ab に", "に", 0)).toBe(false);
  expect(completesCell("aa", "aaa", "aaa", 0)).toBe(true);
  expect(completesCell("", "riječ", "riječ ", 0)).toBe(true);
  expect(completesCell("rijec", "riječ X", "riječ", 0)).toBe(false);
  expect(completesCell("rijec", "rije", "rije", 0)).toBe(false);
});
