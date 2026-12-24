import { describe, expect, it } from "vitest";

import { placeRanges, type OriginRange, type TextBlock } from "../provenance/marked-text";
import { paragraphOriginMessages as t } from "./messages.hr";
import { OPENING_POINTS, openingOf, paragraphOrigin, shareOf } from "./model";

// Invented text; no real person or work.
const range = (blockId: string, start: number, end: number, kind: OriginRange["kind"]): OriginRange => ({ blockId, start, end, kind, segmentRef: null });
const block = (id: string, text: string, heading = false): TextBlock => ({ id, heading, text });

describe("NAST-POVIJEST-NASTANKA: paragraph shares", () => {
  it("counts pasted (known and unknown source) and unknown input apart, per paragraph, in code points", () => {
    const text = placeRanges(5, [block("h", "Naslov", true), block("p1", "Ovo je zalijepljeno i ovo tipkano."), block("p2", "Sve 🙂 je tipkano.")], [
      range("p1", 0, 10, "pasted_known"),
      range("p1", 10, 20, "pasted_unknown"),
      range("p1", 20, 34, "typed"),
      range("p2", 0, 17, "typed"),
    ]);
    const got = paragraphOrigin(text);
    expect(got.revision).toBe(5);
    expect(got.rows).toEqual([{ place: 2, opening: "Ovo je zalijepljeno i ovo tipkano.", characters: 34, pasted: { characters: 20, percent: 59 }, unknown: { characters: 0, percent: 0 }, unrecorded: { characters: 0, percent: 0 } }]);
    expect(got.others).toBe(1);
    expect(got.skipped).toBe(0);
  });

  it("names input without typing apart from a paste and never counts typed, assistant or imported text", () => {
    const text = placeRanges(2, [block("p1", "abcdefghij")], [
      range("p1", 0, 2, "unknown_input"),
      range("p1", 2, 4, "assistant_inserted"),
      range("p1", 4, 6, "imported_file"),
      range("p1", 6, 8, "assistant_match"),
      range("p1", 8, 10, "typed"),
    ]);
    const [row] = paragraphOrigin(text).rows;
    expect(row?.unknown).toEqual({ characters: 2, percent: 20 });
    expect(row?.pasted).toEqual({ characters: 0, percent: 0 });
    expect(row?.unrecorded).toEqual({ characters: 0, percent: 0 });
    expect(Object.keys(row ?? {}).sort()).toEqual(["characters", "opening", "pasted", "place", "unknown", "unrecorded"]);
  });

  it("keeps document order whatever the size, leaves out headings and empty paragraphs, and counts the rest", () => {
    const text = placeRanges(9, [
      block("p1", "malo zalijepljeno ovdje"), block("h", "Zalijepljen naslov", true), block("p2", ""), block("p3", "sve zalijepljeno"), block("p4", "ništa"),
    ], [
      range("p1", 0, 4, "pasted_unknown"), range("p1", 4, 23, "typed"), range("h", 0, 5, "pasted_unknown"),
      range("p3", 0, 16, "pasted_unknown"), range("p4", 0, 5, "typed"),
    ]);
    const got = paragraphOrigin(text);
    expect(got.rows.map((row) => [row.place, row.pasted.percent])).toEqual([[1, 17], [4, 100]]);
    expect(got.others).toBe(1);
  });

  it("says ranges that do not fit the text apart and does not count them", () => {
    const text = placeRanges(3, [block("p1", "kratko")], [range("p1", 0, 99, "pasted_unknown"), range("drugi", 0, 1, "pasted_unknown")]);
    const got = paragraphOrigin(text);
    expect(got.rows.map((row) => [row.place, row.pasted.characters, row.unrecorded.percent])).toEqual([[1, 0, 100]]);
    expect(got.others).toBe(0);
    expect(got.skipped).toBe(2);
  });

  it("lists text no range covers as unrecorded, never as a paragraph without paste (PRODUCT §5 rule 3)", () => {
    const text = placeRanges(4, [block("p1", "Tipkano ovdje."), block("p2", "Bez ikakvog zapisa."), block("p3", "Pola zapisa")], [
      range("p1", 0, 14, "typed"),
      range("p3", 0, 4, "typed"),
    ]);
    const got = paragraphOrigin(text);
    expect(got.rows.map((row) => [row.place, row.pasted.percent, row.unknown.percent, row.unrecorded.percent])).toEqual([[2, 0, 0, 100], [3, 0, 0, 64]]);
    expect(got.others).toBe(1);
  });

  it("rounds a share to a whole percent and keeps a tiny share above zero in characters", () => {
    expect(shareOf(1, 3)).toEqual({ characters: 1, percent: 33 });
    expect(shareOf(1, 200)).toEqual({ characters: 1, percent: 1 });
    expect(shareOf(1, 1000)).toEqual({ characters: 1, percent: 0 });
    expect(shareOf(5, 4)).toEqual({ characters: 4, percent: 100 });
    expect(shareOf(199, 200)).toEqual({ characters: 199, percent: 99 });
    expect(shareOf(200, 200)).toEqual({ characters: 200, percent: 100 });
    expect(shareOf(1, 200).percent + shareOf(199, 200).percent).toBe(100);
    expect(shareOf(0, 10)).toEqual({ characters: 0, percent: 0 });
    expect(shareOf(3, 0)).toEqual({ characters: 0, percent: 0 });
    expect(shareOf(Number.NaN, 10)).toEqual({ characters: 0, percent: 0 });
  });

  it("cuts the opening at a whole word", () => {
    expect(openingOf("  kratak   odlomak ")).toBe("kratak odlomak");
    const long = `${"riječ ".repeat(20)}kraj`;
    const cut = openingOf(long);
    expect(cut.endsWith("riječ…")).toBe(true);
    expect(Array.from(cut).length).toBeLessThanOrEqual(OPENING_POINTS + 1);
    expect(openingOf("x".repeat(60))).toBe(`${"x".repeat(OPENING_POINTS)}…`);
  });

  it("names unrecorded text as the map does, never as a gap in the record, and agrees in number", () => {
    expect(t.colUnrecorded).toBe("Bez zapisa o načinu unosa");
    expect(Object.values(t).filter((v): v is string => typeof v === "string").join(" ").toLowerCase()).not.toContain("praznin");
    expect(t.skipped(1)).toBe("1 zabilježeni odsječak nije moguće smjestiti u tekst; nije uračunat.");
    expect(t.skipped(3)).toBe("3 zabilježena odsječka nije moguće smjestiti u tekst; nisu uračunata.");
    expect(t.skipped(5)).toBe("5 zabilježenih odsječaka nije moguće smjestiti u tekst; nisu uračunati.");
  });
});
