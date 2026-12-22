// IDE-F3-WEB-PREDAJA-BLOK: the word range is said clearly, with the real count and range, and never as a stop.
import { Schema } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";

import { findForbiddenTerms } from "../../../../scripts/forbidden-terms/terms.ts";
import { countedWords, lengthNotice, lengthPlaces, submittedNotices } from "./word-range";

const plain = (text: string | undefined) => text?.replace(/\u00a0/g, " ");

describe("lengthNotice", () => {
  it.each([
    [1499, { min: 1500, max: 2000 }, "low", "Premalo riječi", "Rad ima 1 499 riječi, a zadatak traži 1 500–2 000 riječi. Nedostaje 1 riječ. To ne zaustavlja predaju."],
    [2003, { min: 1500, max: 2000 }, "high", "Previše riječi", "Rad ima 2 003 riječi, a zadatak traži 1 500–2 000 riječi. Višak: 3 riječi. To ne zaustavlja predaju."],
    [9, { min: 10, max: null }, "low", "Premalo riječi", "Rad ima 9 riječi, a zadatak traži najmanje 10 riječi. Nedostaje 1 riječ. To ne zaustavlja predaju."],
    [11, { min: null, max: 10 }, "high", "Previše riječi", "Rad ima 11 riječi, a zadatak traži najviše 10 riječi. Višak: 1 riječ. To ne zaustavlja predaju."],
    [0, { min: 10, max: 20 }, "low", "Premalo riječi", "Rad ima 0 riječi, a zadatak traži 10–20 riječi. Nedostaje 10 riječi. To ne zaustavlja predaju."],
  ] as const)("%i words against %j", (words, range, kind, title, text) => {
    const notice = lengthNotice(words, range);
    expect({ kind: notice?.kind, title: notice?.title, text: plain(notice?.text) }).toEqual({ kind, title, text });
    expect(findForbiddenTerms(`${notice?.title} ${notice?.text}`)).toEqual([]);
  });

  it("says nothing on either limit, inside the range and without one", () => {
    for (const words of [10, 15, 20]) expect(lengthNotice(words, { min: 10, max: 20 })).toBeNull();
    expect(lengthNotice(0, null)).toBeNull();
  });
});

describe("submittedNotices", () => {
  it("names the server's own count and bound, and that the work is submitted", () => {
    expect(submittedNotices([{ rule: "word_min", required: 1500, actual: 1499 }]).map((n) => [n.kind, plain(n.text)]))
      .toEqual([["low", "Predana verzija ima 1 499 riječi, a zadatak traži najmanje 1 500 riječi. Nedostaje 1 riječ. Rad je predan."]]);
    expect(submittedNotices([{ rule: "word_max", required: 3000, actual: 3001 }]).map((n) => [n.kind, plain(n.text)]))
      .toEqual([["high", "Predana verzija ima 3 001 riječ, a zadatak traži najviše 3 000 riječi. Višak: 1 riječ. Rad je predan."]]);
    expect(submittedNotices(undefined)).toEqual([]);
  });
});

describe("lengthPlaces", () => {
  const schema = new Schema({
    nodes: {
      doc: { content: "block*" }, text: { group: "inline" },
      paragraph: { group: "block", content: "inline*" },
      heading: { group: "block", content: "inline*", attrs: { level: { default: 1 } } },
      codeBlock: { group: "block", content: "text*" }, table: { group: "block", content: "paragraph+" },
      box: { group: "block", content: "paragraph+" }, atom: { group: "inline", inline: true },
    },
  });
  const block = (type: string, text: string) => schema.node(type, null, text ? [schema.text(text)] : []);
  const at = (doc: ReturnType<typeof schema.node>, pos: number) => doc.resolve(pos).parent.textContent;

  it("too few leads to the end of the text before the literature, too many to the longest part", () => {
    const doc = schema.node("doc", null, [
      block("heading", "1. Uvod"), block("paragraph", "Kratak uvod."),
      block("heading", "2. Razrada"), block("paragraph", "Ovo je najdulji dio oglednog rada."),
      block("heading", "3. Zaključak"), block("paragraph", "Kraj."),
      block("heading", "Literatura"), block("paragraph", "Ogledni izvor s jako dugim naslovom koji se ne broji u duljinu dijela rada."),
    ]);
    const { low, high } = lengthPlaces(doc);
    expect(at(doc, low)).toBe("Kraj.");
    expect(doc.resolve(low).parentOffset).toBe("Kraj.".length);
    expect(at(doc, high)).toBe("2. Razrada");
  });

  const heading = (level: number, text: string) => schema.node("heading", { level }, [schema.text(text)]);
  const long = "Ogledni zapis s mnogo riječi koje ne pripadaju tekstu samoga oglednog rada i zato se ne broje.";

  it.each(["Literatura", "5. Prilozi", "Prilog 1: Upitnik"])("subheadings under %s stay behind the text", (title) => {
    const doc = schema.node("doc", null, [
      heading(1, "1. Uvod"), block("paragraph", "Kratak uvod."),
      heading(1, title), heading(2, "Mrežni izvori"), block("paragraph", long), heading(3, "Ostalo"), block("paragraph", long),
    ]);
    const { low, high } = lengthPlaces(doc);
    expect(at(doc, low)).toBe("Kratak uvod.");
    expect(at(doc, high)).toBe("1. Uvod");
  });

  it("appendices and the summary after the literature are not where the text ends", () => {
    const doc = schema.node("doc", null, [
      heading(1, "Zaključak"), block("paragraph", "Kraj."),
      heading(1, "Literatura"), block("paragraph", long), heading(1, "Prilozi"), block("paragraph", long),
      heading(1, "Sažetak"), block("paragraph", long),
    ]);
    expect(at(doc, lengthPlaces(doc).low)).toBe("Kraj.");
  });

  it("a subsection about sources ends at the next heading of its level", () => {
    const doc = schema.node("doc", null, [
      heading(1, "Metoda"), heading(2, "2.1. Izvori"), block("paragraph", "Popis."),
      heading(2, "2.2. Postupak"), block("paragraph", "Opis postupka."),
      heading(1, "Rezultati"), block("paragraph", "Nalaz."),
    ]);
    expect(at(doc, lengthPlaces(doc).low)).toBe("Nalaz.");
  });

  it("code and tables carry no words and are not where the text is added", () => {
    const cell = schema.node("table", null, [block("paragraph", long)]);
    const doc = schema.node("doc", null, [
      heading(1, "Uvod"), block("paragraph", "Dvije riječi."),
      heading(1, "Kod"), block("paragraph", "Primjer."), cell, block("codeBlock", long),
    ]);
    const { low, high } = lengthPlaces(doc);
    expect(at(doc, low)).toBe("Primjer.");
    expect(at(doc, high)).toBe("Uvod");
    expect(countedWords(doc)).toBe(5);
  });

  it("counts a box and splits words at an inline atom", () => {
    const doc = schema.node("doc", null, [
      schema.node("box", null, [block("paragraph", "u okviru")]),
      schema.node("paragraph", null, [schema.text("Prva"), schema.node("atom"), schema.text("riječ")]),
    ]);
    expect(countedWords(doc)).toBe(4);
  });

  it("an empty work leads to its first position", () => {
    const doc = schema.node("doc", null, [block("paragraph", "")]);
    expect(lengthPlaces(doc)).toEqual({ low: 1, high: 1 });
  });
});
