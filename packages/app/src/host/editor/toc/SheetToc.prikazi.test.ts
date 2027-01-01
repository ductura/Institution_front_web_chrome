import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SheetTocBox, sheetPrikazi } from "./SheetToc";

type Node = { type: { name: string }; attrs: Record<string, unknown> };
const docOf = (nodes: Array<[string, Record<string, unknown>]>) => ({
  descendants: (visit: (node: Node, pos: number) => boolean | void) => {
    nodes.forEach(([name, attrs], i) => visit({ type: { name }, attrs }, i * 10));
  },
});

describe("Popis tablica i Popis slika on the sheet (prototype features.js 229)", () => {
  it("numbers the tables and the figures each within its kind, in the order of the text", () => {
    const prikazi = sheetPrikazi(docOf([
      ["paragraph", {}],
      ["table", { title: "Ogledna tablica" }],
      ["image", { title: " Ogledna slika " }],
      ["table", { title: null }],
    ]));
    expect(prikazi.tables).toEqual([{ pos: 10, n: 1, title: "Ogledna tablica" }, { pos: 30, n: 2, title: "" }]);
    expect(prikazi.figures).toEqual([{ pos: 20, n: 1, title: "Ogledna slika" }]);
  });

  it("draws each list after Literatura, an untitled one as \"bez naslova\"", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, {
      lines: [], onSelect: () => {},
      prikazi: { tables: [{ pos: 1, n: 1, title: "" }], figures: [{ pos: 2, n: 1, title: "Ogledna slika" }], listings: [{ pos: 3, n: 1, title: "Ogledni ispis" }], formulas: [{ pos: 4, n: 1, title: "" }], appendices: [] },
    }));
    const at = (text: string) => html.indexOf(text);
    expect(at(">Literatura<")).toBeLessThan(at(">Popis tablica</h2>"));
    expect(at(">Popis tablica</h2>")).toBeLessThan(at("Tablica 1. bez naslova"));
    expect(at("Tablica 1. bez naslova")).toBeLessThan(at(">Popis slika</h2>"));
    expect(at("Slika 1. Ogledna slika")).toBeLessThan(at(">Popis ispisa</h2>"));
    expect(at(">Popis ispisa</h2>")).toBeLessThan(at("Ispis 1. Ogledni ispis"));
  });

  it("leaves a list out when the text has none of its kind", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {} }));
    expect(html).not.toContain("Popis tablica");
    expect(html).not.toContain("Popis slika");
    expect(html).not.toContain("Popis ispisa");
  });
});
it("keeps the whole accessible caption and page for long entries in both lists", () => {
  const title = "Pregled rezultata ".repeat(6) + "prema mjestu mjerenja";
  const prikazi = sheetPrikazi(docOf([["table", { title }], ["image", { title }]]));
  const html = renderToStaticMarkup(createElement(SheetTocBox, {
    lines: [], onSelect: () => {}, prikazi, itemPage: pos => pos === 0 ? 8 : 15,
  }));
  expect(html).toContain(`aria-label="Tablica 1. ${title} 8"`);
  expect(html).toContain(`aria-label="Slika 1. ${title} 15"`);
  expect(html).toContain(`title="Slika 1. ${title}"`);
  expect(html.match(/…<\/span>/gu)).toHaveLength(2);
  expect(prikazi.figures[0]?.title).toBe(title);
  expect(prikazi.tables[0]?.title).toBe(title);
});

describe("ED-POB-129: list of formulas", () => {
  it("lists every block formula under its number, and none inside the text", () => {
    const prikazi = sheetPrikazi(docOf([["formula", {}], ["paragraph", {}], ["formula", {}]]));
    expect(prikazi.formulas.map((item) => item.n)).toEqual([1, 2]);
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {}, prikazi }));
    expect(html).toContain("Popis formula");
    expect(html).toContain("Formula (2)");
  });
});

describe("ED-POB-130: list of appendices", () => {
  it("lists the chapters that are appendices under their letters", () => {
    const prikazi = sheetPrikazi(docOf([["heading", { level: 1 }], ["heading", { level: 1, appendix: true }], ["heading", { level: 1, appendix: true }]]));
    expect(prikazi.appendices.map((item) => item.n)).toEqual([1, 2]);
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {}, prikazi }));
    expect(html).toContain("Popis priloga");
    expect(html).toContain("Prilog B.");
  });
});

describe("ED-POB-131: index of terms", () => {
  it("lists a term once with its pages, its sub-term below, and a “see” entry without a page", () => {
    const index = [
      { term: "Polis", positions: [1, 10, 20] },
      { term: "Polis", sub: "grčki", seeAlso: "država", positions: [30] },
      { term: "Urbs", see: "Polis", positions: [40] },
    ];
    const html = renderToStaticMarkup(createElement(SheetTocBox, {
      lines: [], onSelect: () => {}, itemPage: (pos: number) => (pos < 20 ? 2 : 5),
      prikazi: { tables: [], figures: [], listings: [], formulas: [], appendices: [], index },
    }));
    expect(html).toContain("Kazalo pojmova");
    expect(html).toContain("2, 5");
    expect(html).toContain("grčki, vidi također država");
    expect(html).toContain("Urbs, vidi Polis");
    expect(html.match(/>Polis</g)).toHaveLength(1);
  });
});

describe("ED-POB-141: a group of pictures", () => {
  it("is one figure in the list under the group's title, and its pictures are lettered", () => {
    const group = { id: "g", columns: 2, title: "Usporedba" };
    const prikazi = sheetPrikazi(docOf([["image", { group, title: "Prva" }], ["image", { group, title: "Druga" }], ["image", { title: "Sama" }]]));
    expect(prikazi.figures.map((item) => [item.n, item.title])).toEqual([[1, "Usporedba"], [2, "Sama"]]);
    expect(prikazi.grouped?.map((item) => [item.letter, item.title])).toEqual([["a", "Prva"], ["b", "Druga"]]);
  });
});
