import { describe, expect, it } from "vitest";
import { blockEdits, liveTypography, type TypographyBlock } from "./typography.ts";

const apply = (text: string) => blockEdits(text).reduceRight((t, e) => t.slice(0, e.from) + e.replacement + t.slice(e.to), text);
const p = (text: string): TypographyBlock => ({ kind: "paragraph", text });

describe("blockEdits", () => {
  it("puts a no-break space between a number and %", () => {
    expect(apply("Udio je 10 %, a lani 7%.")).toBe("Udio je 10\u00a0%, a lani 7\u00a0%.");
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

describe("liveTypography", () => {
  it("names the block and keeps out of quotations, code and the reference list", () => {
    const blocks: TypographyBlock[] = [
      p("Čisto."), { kind: "quote", text: "Rast 5%." }, { kind: "other", text: "x=5%2" },
      { kind: "list", text: "Rast 5%." }, { kind: "heading", text: "Literatura" }, p("Udio 9% (  str. )."),
    ];
    const { edits, notes } = liveTypography(blocks, 4);
    expect(edits.map((e) => [e.kind, e.block])).toEqual([["percent-space", 3]]);
    expect(notes).toEqual([]);
  });

  it("reports Lekta's findings that have no automatic change, at their block", () => {
    const { notes } = liveTypography([
      { kind: "quote", text: "( navod )" }, p("Vrijednost 3,5 i ( zagrada )."), p("Vrijednost 4.5 i r\u0430d."),
    ]);
    expect(notes.map((n) => [n.block, n.title])).toEqual([
      [1, "Razmak uz zagradu"], [1, "Razmak uz zagradu"],
      [2, "Ćirilični homoglif u latiničnoj riječi"], [2, "Nedosljedan decimalni separator"],
    ]);
  });

  it("leaves out what Sitnice shows and the dash advice", () => {
    expect(liveTypography([p("Dva  razmaka , i crtica – tu..")]).notes).toEqual([]);
  });
});
