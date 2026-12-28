import { expect, it } from "vitest";

import { piecesOf } from "./pieces";

const at = (codeId: string, start: number, end: number) => ({ codeId, start, end });

it("cuts a line at the edges of its passages and keeps every letter", () => {
  const line = "Prvi ogledni redak.";
  const pieces = piecesOf(line, [at("a", 0, 12), at("b", 5, 18), at("a", 5, 8)]);
  expect(pieces).toEqual([
    { text: "Prvi ", codes: ["a"] }, { text: "ogl", codes: ["a", "b"] }, { text: "edni", codes: ["a", "b"] }, { text: " redak", codes: ["b"] }, { text: ".", codes: [] },
  ]);
  expect(pieces.map((p) => p.text).join("")).toBe(line);
});

it("leaves an unmarked line whole and ignores a passage outside it", () => {
  expect(piecesOf("Redak", [])).toEqual([{ text: "Redak", codes: [] }]);
  expect(piecesOf("Redak", [at("a", 9, 12)])).toEqual([{ text: "Redak", codes: [] }]);
  expect(piecesOf("", [])).toEqual([]);
});
