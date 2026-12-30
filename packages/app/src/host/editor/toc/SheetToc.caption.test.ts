import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { captionText, listCaption } from "./caption-text";
import { pageOfBreaks, SheetTocBox } from "./SheetToc";

// Daniel 7. 12.: the contents on the sheet is drawn like Word's table of contents field. It replaces the prototype's
// caption (`.tkind`) and note, so these checks stand where the caption's did.
describe("the table of contents on the sheet, like Word's", () => {
  it("has no caption above the title and no note under the lines", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [{ key: "h1", number: "1", title: "Uvod", level: 1 }], onSelect: () => {} }));
    expect(html.indexOf("<h2")).toBe(html.indexOf(">") + 1);
    expect(html).not.toContain("Složeno iz naslova");
    expect(html).not.toContain("·");
  });

  it("ends the headings with the line to Literatura (prototype `jumpBib`)", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [{ key: "h1", number: "1", title: "Uvod", level: 1 }], onSelect: () => {} }));
    expect(html.indexOf(">Uvod<")).toBeLessThan(html.indexOf(">Literatura<"));
  });

  it.each(["Literatura", "  LITERATURA  "])("distinguishes the generated list from the chapter %s without dropping its page", (title) => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, {
      lines: [{ key: "bib-heading", number: "6", title, level: 2 }],
      onSelect: () => {}, headingAt: () => 100, pageOf: () => 11,
    }));
    expect(html).toContain(`>${title}</span>`);
    expect(html).toContain(">11</span>");
    expect(html).toContain(">Popis izvora</span>");
    expect(html.match(/<button/g)).toHaveLength(2);
  });

  it("gives each heading a dot leader and its page number when the sheet is paged", () => {
    const at = new Map([["h1", 5], ["h2", 40]]);
    const html = renderToStaticMarkup(createElement(SheetTocBox, {
      lines: [{ key: "h1", number: "1", title: "Uvod", level: 1 }, { key: "h2", number: "2", title: "Kraj", level: 1 }],
      onSelect: () => {}, headingAt: (k: string) => at.get(k), pageOf: (pos: number) => (pos < 20 ? 1 : 3),
    }));
    expect(html).toMatch(/>Uvod<\/span><span class="[^"]*" aria-hidden="true"><\/span><span class="[^"]*">1<\/span>/);
    expect(html).toMatch(/>Kraj<\/span><span class="[^"]*" aria-hidden="true"><\/span><span class="[^"]*">3<\/span>/);
  });

  it("has no leader or page number when the sheet is not paged", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines: [{ key: "h1", number: "1", title: "Uvod", level: 1 }], onSelect: () => {} }));
    const nav = html.slice(0, html.indexOf("</nav>"));
    expect(nav).not.toContain('aria-hidden="true"');
    expect(nav).toMatch(/>Uvod<\/span><\/button>/);
  });
});

describe("pageOfBreaks", () => {
  it("puts a place on the page of the last break at or before it, page 1 before the first", () => {
    const pageOf = pageOfBreaks({ breaks: [{ pos: 100, page: 2 }, { pos: 250, page: 3 }], pages: 3, align: "center" });
    expect(pageOf(0)).toBe(1);
    expect(pageOf(99)).toBe(1);
    expect(pageOf(100)).toBe(2);
    expect(pageOf(249)).toBe(2);
    expect(pageOf(900)).toBe(3);
  });
  it("knows no page while the sheet is not paged", () => {
    expect(pageOfBreaks(undefined)(10)).toBeNull();
    expect(pageOfBreaks({ breaks: [], pages: 0, align: "center" })(10)).toBeNull();
  });
});

describe("short figure and table captions in lists", () => {
  it("keeps a typed prefix only once and shortens only the list at a word boundary", () => {
    const title = "Mjesečni prinos povrća u školskom vrtu prema količini oborina i broju sunčanih sati";
    const item = Object.freeze({ n: 3, title: "Slika 12. " + title });
    const listed = listCaption("Slika", item);
    expect(listed.text).toBe("Slika 3. Mjesečni prinos povrća u školskom vrtu prema količini oborina…");
    expect(listed.full).toBe("Slika 3. " + title);
    expect(captionText("Slika", item)).toBe(listed.full);
  });

  it("keeps a long word readable without cutting a grapheme or abbreviating code listings", () => {
    const title = "🧑‍🌾".repeat(90);
    expect(listCaption("Tablica", { n: 2, title }).text).toBe("Tablica 2. " + "🧑‍🌾".repeat(60) + "…");
    expect(listCaption("Ispis", { n: 2, title })).toEqual({ text: "Ispis 2. " + title });
    expect(listCaption("Slika", { n: 1, title: "Kratko" })).toEqual({ text: "Slika 1. Kratko" });
  });
});
