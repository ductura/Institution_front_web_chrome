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

  const mass = { rows: [["Uzorak", "Masa"], ["A", "3,2"], ["B", "3,9"]], header: true, title: "Masa uzoraka u kg" };
  const judged = (sentence: string, table: typeof counts) => {
    const { checked, outside } = numbersOutsideTables(sentence, [table], NOWHERE);
    return outside.length > 0 ? "outside" : checked > 0 ? "same" : "unsure";
  };
  const column = (heading: string, ...cells: string[]) => ({ rows: [["Uzorak", heading], ...cells.map((cell, i) => [["Prvi", "Drugi", "Treći"][i]!, cell])], header: true, title: "Ogledni uzorci" });

  it.each(["39 kg", "390 kg", "3900 kg", "3 900 kg", "0,39 kg", "32 kg", "320 kg", "3,9 t", "390 g", "39 g"])("another order of magnitude is not the same: %s", (number) => {
    expect(judged(`Masa uzorka je ${number}.`, mass)).toBe("outside");
  });

  it.each(["3,9 kg", "3.9 kg", "3900 g", "3.900 g", "3 900 g", "0,0039 t", "7,1 kg", "7100 g", "0,7 kg", "700 g"])("the same mass in its own or another unit: %s", (number) => {
    expect(judged(`Masa uzorka je ${number}.`, mass)).toBe("same");
  });

  it.each([
    ["in the heading", column("Duljina (m)", "2,5", "4,1")], ["after a comma", column("Duljina, m", "2,5", "4,1")],
    ["in brackets", column("Duljina [m]", "2,5", "4,1")], ["in the cell", column("Duljina", "2,5 m", "4,1 m")],
    ["beside the number", { rows: [["Duljina u m", "2,5"], ["Širina u m", "4,1"]], header: false, title: "Mjere" }],
  ])("reads the unit of the table %s", (_name, table) => {
    expect(judged("Uzorak je dug 250 cm.", table)).toBe("same");
    expect(judged("Uzorak je dug 25 cm.", table)).toBe("outside");
    expect(judged("Uzorak je dug 25 m.", table)).toBe("outside");
  });

  it("the nearest unit counts, and values of different units are not added", () => {
    const table = { rows: [["Uzorak", "Masa (kg)", "Duljina (cm)"], ["A", "3,2", "40"], ["B", "3,9", "55"]], header: true, title: "Mjere u mm" };
    expect(judged("Uzorak je dug 0,55 m.", table)).toBe("same");
    expect(judged("Uzorak je dug 5,5 m.", table)).toBe("outside");
    expect(judged("Uzorak ima 43,2 kg.", table)).toBe("outside");
    expect(judged("Uzorak je dug 95 cm.", table)).toBe("same");
  });

  it("a table in thousands or millions says so", () => {
    for (const heading of ["Masa (tis. kg)", "Masa u tisućama kg", "Masa, tisuće kg"]) {
      expect([heading, judged("Masa je 3900 kg.", column(heading, "3,2", "3,9"))]).toEqual([heading, "same"]);
      expect([heading, judged("Masa je 390 kg.", column(heading, "3,2", "3,9"))]).toEqual([heading, "outside"]);
      expect([heading, judged("Masa je 3,9 kg.", column(heading, "3,2", "3,9"))]).toEqual([heading, "unsure"]);
    }
    expect(judged("Sudjelovalo je 1200 ispitanika.", column("Sudionici (u tisućama)", "1,2", "2,5"))).toBe("same");
    expect(judged("Sudjelovalo je 1.200.000 ispitanika.", column("Sudionici (milijuni)", "1,2", "2,5"))).toBe("same");
    expect(judged("Sudjelovalo je 1200 ispitanika.", column("Stopa na tisuću stanovnika", "1,2", "2,5"))).toBe("unsure");
  });

  it("neither confirms nor denies when the table names no unit, another one, or two", () => {
    expect(judged("Uzorak je dug 250 cm.", column("Duljina", "2,5", "4,1"))).toBe("unsure");
    expect(judged("Uzorak je dug 2,5 cm.", column("Masa (kg)", "2,5", "4,1"))).toBe("unsure");
    expect(judged("Gustoća je 2,5 kg/m.", column("Masa (kg)", "2,5", "4,1"))).toBe("unsure");
    expect(judged("Uzorak je dug 250 cm.", { ...column("Vrijednost", "2,5", "4,1"), title: "Masa (kg) i duljina (m)" })).toBe("unsure");
    expect(judged("Uzorak je dug 2,5 cm.", column("Duljina", "2,5", "4,1"))).toBe("same");
  });

  it("a count or a percentage ten times as large is not the same", () => {
    expect(judged("Bilo je 480 ispitanika.", counts)).toBe("outside");
    expect(judged("Potvrdno je odgovorilo 39 % ispitanih.", column("Udio (%)", "0,39", "0,21"))).toBe("outside");
    expect(judged("Potvrdno je odgovorilo 39 % ispitanih.", column("Udio", "0,39", "0,21"))).toBe("same");
  });

  it("a number with a dot is read as thousands first", () => {
    expect(judged("Masa uzorka je 3.900 kg.", mass)).toBe("unsure");
  });
});
