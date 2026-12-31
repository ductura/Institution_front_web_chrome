import { describe, expect, it } from "vitest";
import { splitAtStopPhrases } from "../../../../../lekta/ductura/izvori.mjs";
import { findMatches, missingNumbers, type SourceText } from "./places";

const source = (...texts: string[]): SourceText => ({ key: "k", name: "izvor.pdf", unit: "page", parts: texts.map((text, i) => ({ n: i + 1, text })) });
const works = (...texts: string[]) => texts.map((text, i) => ({ pos: i * 1000, text }));
const all = (n: number) => new Set(Array.from({ length: n }, (_, i) => i));
const find = (texts: string[], sources: SourceText[]) => findMatches(works(...texts), all(texts.length), sources, splitAtStopPhrases, () => false);
const RUN = "mjerenje protoka vode u gradskom vodovodu pokazuje stabilan rast potrošnje";

describe("the same text in the work and in a source", () => {
  it("names the place in both, over a line break and in any case", async () => {
    const work = `Autori navode da ${RUN} ljeti.`;
    const matches = await find([work], [source("Prva stranica o drugome.", `Zaključno, ${RUN.replace("vodovodu ", "vodovodu\n").replace("mjerenje", "Mjerenje")} zimi.`)]);
    expect(matches).toHaveLength(1);
    const [m] = matches!;
    expect(work.slice(m!.from, m!.to)).toBe(RUN);
    expect(m).toMatchObject({ block: 0, source: 0, part: 2, words: 10 });
    expect(m!.text.toLowerCase()).toBe(RUN);
    expect(m!.before).toContain("Zaključno,");
  });

  it("leaves out text in quotation marks and does not join the words around them", async () => {
    expect(await find([`Autori pišu: „${RUN}” ljeti.`], [source(RUN)])).toEqual([]);
    const words = RUN.split(" ");
    const split = `${words.slice(0, 5).join(" ")} „umetnuto ovdje” ${words.slice(5).join(" ")}`;
    expect(await find([split], [source(RUN)])).toEqual([]);
    // An unquoted run beside a quotation in the same paragraph is still shown.
    expect(await find([`„Nešto sasvim drugo”, a ${RUN}.`], [source(RUN)])).toHaveLength(1);
  });

  it("leaves out seven words, and never joins two paragraphs", async () => {
    const words = RUN.split(" ");
    expect(await find([words.slice(0, 7).join(" ")], [source(RUN)])).toEqual([]);
    expect(await find([words.slice(0, 5).join(" "), words.slice(5).join(" ")], [source(RUN)])).toEqual([]);
  });

  it("shows a place once, with the longest source", async () => {
    const matches = await find([`${RUN} ljeti`], [source(RUN.split(" ").slice(0, 8).join(" ")), source(`${RUN} ljeti`)]);
    expect(matches!.map((m) => [m.source, m.words])).toEqual([[1, 11]]);
  });

  it("stops when asked", async () => {
    expect(await findMatches(works(RUN), all(1), [source(RUN)], splitAtStopPhrases, () => true)).toBeNull();
  });
});

describe("numbers no source has", () => {
  const claim = (raw: string, paragraphIndex = 1, kind = "measurement") => ({ kind, raw, paragraphIndex });
  const missing = (text: string, raws: string[], ...parts: string[]) => missingNumbers(raws.map((r) => claim(r)), works(text), [source(...parts)]).map((n) => n.raw);

  it("does not report a number the source writes in another way", () => {
    expect(missing("Duljina je 12,5 km.", ["12,5 km"], "duljina 12.5 km")).toEqual([]);
    expect(missing("Duljina je 1.250 km.", ["250 km"], "duljina 1 250 km")).toEqual([]);
    expect(missing("Dana 3.5.2024 mjereno je.", ["3.5.2024"], "dana 3. 5. 2024.")).toEqual([]);
  });

  it("shows the whole written number, once in a paragraph", () => {
    expect(missing("Duljina je 1.250 km, dakle 1.250 km.", ["250 km", "250 km"], "duljina 900 km")).toEqual(["1.250 km"]);
  });

  it("does not take a decimal for its digits or for a part of it", () => {
    expect(missing("Prosjek je 3,85.", ["85"], "prosjek 4,85 od 85 ispitanika i 385 drugih")).toEqual(["3,85"]);
    expect(missing("Masa je 38,5 kg.", ["38,5 kg"], "masa 3,85 kg")).toEqual(["38,5 kg"]);
    expect(missing("Udio je 85 %.", ["85 %"], "udio 3,85 %")).toEqual(["85 %"]);
    expect(missing("Prosjek je 3,85 i 3,5 kg.", ["85", "3,5 kg"], "prosjek 3.85 i 3,50 kg")).toEqual([]);
  });

  it("finds a number in a row of cells and with thousands and decimals", () => {
    expect(missing("Ukupno 250 i 300.", ["250", "300"], "10 250 300")).toEqual([]);
    expect(missing("Ukupno 1.250,5 kg.", ["250,5 kg"], "ukupno 1 250,5 kg")).toEqual([]);
    expect(missing("Ukupno 1.250,5 kg.", ["250,5 kg"], "ukupno 1,250.5 kg")).toEqual([]);
  });

  it("names the paragraph and the place", () => {
    const texts = works("Bez brojki.", "Snaga je 42 kW.");
    const [n] = missingNumbers([claim("42 kW", 2)], texts, [source("Snaga je 40 kW.")]);
    expect(n).toMatchObject({ block: 1, raw: "42 kW" });
    expect(texts[1]!.text.slice(n!.from, n!.to)).toBe("42 kW");
  });
});
