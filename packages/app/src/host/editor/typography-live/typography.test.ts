import { describe, expect, it } from "vitest";
import { blockEdits, typographyNotes, type TypographyBlock } from "./typography.ts";

const apply = (text: string) => blockEdits(text).reduceRight((t, e) => t.slice(0, e.from) + e.replacement + t.slice(e.to), text);
const p = (text: string): TypographyBlock => ({ kind: "paragraph", text });

describe("blockEdits", () => {
  it("keeps the % on the line of its number, and leaves 7% as it is: faculties differ about the space", () => {
    expect(apply("Udio je 10 %, a lani 7%.")).toBe("Udio je 10\u00a0%, a lani 7%.");
  });

  it("adds the space a sentence end is missing", () => {
    expect(apply("Ovo je kraj.Nova rečenica!Još jedna?Da.")).toBe("Ovo je kraj. Nova rečenica! Još jedna? Da.");
  });

  it.each([
    "Već ispravno: 10\u00a0% i 5\u202f%.",
    "Porast od 10%-tnog udjela.",
    "Vidi https://primjer.hr/a%20b?X i www.primjer.hr/kraj.Nova",
    "Pišite na ime.Prezime@primjer.hr danas.",
    "Tvrtka d.o.o. i autor I.Horvat, datoteka rad.docx, broj 3,14.",
    "10\n% i %",
    "",
  ])("leaves %j as it is", (text) => {
    expect(blockEdits(text)).toEqual([]);
  });

  it("gives nothing more once applied", () => {
    expect(blockEdits(apply("Ima 5 % više.Kraj."))).toEqual([]);
  });

  it("does not repeat what Sitnice and the typed quotes already do", () => {
    expect(blockEdits('Dva  razmaka , zarez,bez "navodnika" i...')).toEqual([]);
  });
});

describe("typographyNotes", () => {
  it("reports Lekta's findings that have no automatic change, at their block", () => {
    const notes = typographyNotes([{ kind: "quote", text: "( navod )" }, p("Vrijednost 3,5 i ( zagrada )."), p("Vrijednost 4.5 i r\u0430d.")]);
    expect(notes.map((n) => [n.block, n.kind])).toEqual([[1, "bracket"], [1, "bracket"], [2, "cyrillic"], [2, "decimal"]]);
  });

  it("keeps out of the reference list and leaves out what Sitnice shows and the dash advice", () => {
    expect(typographyNotes([p("Čisto."), { kind: "heading", text: "Literatura" }, p("Izvor (  str. ).")], 1)).toEqual([]);
    expect(typographyNotes([p("Dva  razmaka , i crtica – tu..")])).toEqual([]);
  });
});

describe("a number keeps its unit and a page reference its number (EF-267)", () => {
  const kinds = (text: string) => blockEdits(text).map((e) => [e.kind, text.slice(0, e.from).split(" ").at(-1)]);

  it("offers a no-break space before a unit and after str. or s.", () => {
    expect(kinds("Put je 5 km i traje 20 min (Horvat 2020, str. 15; s. 3).")).toEqual([
      ["unit-space", "5"], ["unit-space", "20"], ["page-space", "str."], ["page-space", "s."],
    ]);
  });

  it("leaves words that only look like a unit, and a space that already holds", () => {
    expect(kinds("Došlo je 5 s juga, 3 mjeseca i 2 a ne 3, 5\u00a0km, str.\u00a07.")).toEqual([]);
  });
});
