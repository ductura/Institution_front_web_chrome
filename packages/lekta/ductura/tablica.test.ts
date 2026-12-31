import { describe, expect, it } from "vitest";
import { numbersOutsideTables, valuesIn } from "./tablica.mjs";

const NOWHERE = new Set<number>();
const counts = { rows: [["Skupina", "Broj"], ["Prva", "48"], ["Druga", "72"], ["Treća", "30"]], header: true, title: "Sudionici" };
const percents = { rows: [["Odgovor", "2020.", "2024."], ["Da", "35,4", "41,2"], ["Ne", "64,6", "58,8"]], header: true, title: "Odgovori u postotcima" };
const both = { rows: [["Odgovor", "n", "%"], ["Da", "53", "44,2"], ["Ne", "40", "33,3"], ["Ne zna", "27", "22,5"]], header: true, title: "Odgovori" };
const raws = (sentence: string, table: typeof counts, elsewhere: ReadonlySet<number> = NOWHERE) => numbersOutsideTables(sentence, [table], elsewhere).outside.map((n) => n.raw);

describe("numbers of a sentence against its table (EF-157)", () => {
  it("names a number the table does not hold, with its place", () => {
    const sentence = "Potvrdno je odgovorilo 38,4 % ispitanih.";
    const { checked, outside: [found] } = numbersOutsideTables(sentence, [percents], NOWHERE);
    expect(checked).toBe(1);
    expect(found).toEqual({ raw: "38,4 %", from: 23, to: 29 });
    expect(sentence.slice(found!.from, found!.to)).toBe("38,4 %");
    expect(raws("U prvoj skupini bilo je 84 ispitanika.", counts)).toEqual(["84"]);
    expect(raws("Odgovor Da dalo je 47 % ispitanih.", both)).toEqual(["47 %"]);
  });

  it.each([
    ["the same number", "Potvrdno je odgovorilo 35,4 % ispitanih.", percents],
    ["the word for percent", "Potvrdno je odgovorilo 35,4 posto ispitanih.", percents],
    ["a decimal point", "Potvrdno je odgovorilo 35.4 % ispitanih.", percents],
    ["a rounded value", "Potvrdno je odgovorilo 35 % ispitanih.", percents],
    ["a difference of two cells", "Udio je porastao za 5,8 %.", percents],
    ["a sum of two cells", "Odgovor je dalo 77,5 % ispitanih.", both],
    ["a share of the total", "Druga skupina čini 48 % uzorka.", counts],
    ["the total of a column", "Ukupno je bilo 150 ispitanika.", counts],
  ])("%s is the same data", (_name, sentence, table) => {
    expect(raws(sentence, table)).toEqual([]);
  });

  it("does not warn about what it cannot judge", () => {
    expect(raws("Oko 38 % ispitanih odgovorilo je potvrdno.", percents)).toEqual([]);
    expect(raws("Udio je između 10 i 20 %, odnosno 10–20 %.", percents)).toEqual([]);
    expect(raws("Udio od 38,4 % odgovorio je potvrdno.", percents)).toEqual(["38,4 %"]);
    expect(raws("Istraživanje iz 2019. obuhvatilo je 3 grada i 12.500 eura.", counts)).toEqual([]);
    expect(raws("Udio je 38,4 %.", { rows: [["Pojam", "Opis"], ["Anketa", "Upitnik"]], header: true, title: "Pojmovi" })).toEqual([]);
    expect(numbersOutsideTables("Udio je 38,4 %.", [], NOWHERE)).toEqual({ checked: 0, outside: [] });
  });

  it("a count told elsewhere in the work is not looked for, a percentage is", () => {
    const elsewhere = valuesIn("U istraživanju je sudjelovalo 1.200 ispitanika, a 38,4 % ih je iz Osijeka.");
    expect(raws("Od 1200 ispitanika potvrdno je odgovorilo 38,4 %.", percents, elsewhere)).toEqual(["38,4 %"]);
  });

  it("reads thousands and units in either form", () => {
    const table = { rows: [["Grad", "Površina"], ["Prvi", "1.250"], ["Drugi", "980"]], header: true, title: "Površina u km" };
    expect(raws("Prvi grad ima 1250 km cesta.", table)).toEqual([]);
    expect(raws("Prvi grad ima 1 250 km cesta.", table)).toEqual([]);
    expect(raws("Prvi grad ima 1.350 km cesta.", table)).toEqual(["1.350 km"]);
  });

  it("any of several mentioned tables may hold the number", () => {
    expect(numbersOutsideTables("Udio je 44,2 %.", [percents, both], NOWHERE)).toEqual({ checked: 1, outside: [] });
  });

  it.each([
    ["a number without a unit", "Prosječna ocjena je 4,8.", percents],
    ["money", "Prihod je 900 eura.", counts],
    ["a count up to ten", "Bilo je 9 ispitanika.", counts],
    ["an approximate number", "Potvrdno je odgovorilo oko 12 % ispitanih.", percents],
    ["a table of words", "Udio je 91 %.", { rows: [["Pojam", "Opis"], ["Anketa", "Upitnik"]], header: true, title: "Pojmovi" }],
  ])("counts nothing as compared: %s", (_name, sentence, table) => {
    expect(numbersOutsideTables(sentence, [table], NOWHERE)).toEqual({ checked: 0, outside: [] });
  });

  it("does not count a number told elsewhere in the work as compared, unless the table holds it", () => {
    expect(numbersOutsideTables("Odgovorilo je 120 ispitanika.", [percents], new Set([120])).checked).toBe(0);
    expect(numbersOutsideTables("Odgovorilo je 48 ispitanika.", [counts], new Set([48]))).toEqual({ checked: 1, outside: [] });
  });
});
