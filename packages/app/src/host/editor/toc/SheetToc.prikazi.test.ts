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
      ["table", { title: "Izmišljena tablica" }],
      ["image", { title: " Izmišljena slika " }],
      ["table", { title: null }],
    ]));
    expect(prikazi.tables).toEqual([{ pos: 10, n: 1, title: "Izmišljena tablica" }, { pos: 30, n: 2, title: "" }]);
    expect(prikazi.figures).toEqual([{ pos: 20, n: 1, title: "Izmišljena slika" }]);
  });

  it("draws each list after Literatura and before the note, an untitled one as \"bez naslova\"", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, {
      lines: [], onSelect: () => {},
      prikazi: { tables: [{ pos: 1, n: 1, title: "" }], figures: [{ pos: 2, n: 1, title: "Izmišljena slika" }], listings: [{ pos: 3, n: 1, title: "Izmišljeni ispis" }] },
    }));
    const at = (text: string) => html.indexOf(text);
    expect(at(">Literatura<")).toBeLessThan(at(">Popis tablica</h2>"));
    expect(at(">Popis tablica</h2>")).toBeLessThan(at("Tablica 1. bez naslova"));
    expect(at("Tablica 1. bez naslova")).toBeLessThan(at(">Popis slika</h2>"));
    expect(at("Slika 1. Izmišljena slika")).toBeLessThan(at(">Popis ispisa</h2>"));
    expect(at("Ispis 1. Izmišljeni ispis")).toBeLessThan(at("Složeno iz naslova i opisa prikaza."));
  });

  it("leaves a list out when the text has none of its kind", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [], onSelect: () => {} }));
    expect(html).not.toContain("Popis tablica");
    expect(html).not.toContain("Popis slika");
    expect(html).not.toContain("Popis ispisa");
  });
});