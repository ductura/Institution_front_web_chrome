// ED-71: "Sadržaj na listu" is kept per person (journal scope) and work, in this browser.
import { beforeEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { readSheetToc, readTocDepth, resetSheetTocForTest, setTocDepth, setSheetToc, sheetTocKey, sheetTocKeyOf, subscribeSheetToc } from "./sheet-toc";
import { SheetTocBox } from "./SheetToc";

const SCOPE_A = "a".repeat(64);
const SCOPE_B = "b".repeat(64);
const memory = () => {
  const kept = new Map<string, string>();
  return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
};

beforeEach(() => resetSheetTocForTest());

describe("sheet-toc key", () => {
  it("is the person's and the work's, the same from the toolbar's work-parts key", () => {
    const workParts = `ductura.editor.work-parts:${JSON.stringify([SCOPE_A, "doc-1"])}`;
    expect(sheetTocKeyOf(workParts)).toBe(sheetTocKey(SCOPE_A, "doc-1"));
    expect(sheetTocKey(SCOPE_A, "doc-1")).not.toBe(sheetTocKey(SCOPE_B, "doc-1"));
    expect(sheetTocKey(SCOPE_A, "doc-1")).not.toBe(sheetTocKey(SCOPE_A, "doc-2"));
    expect(sheetTocKeyOf("something-else")).toBeNull();
  });
});

describe("sheet-toc store", () => {
  it("is on until turned off, keeps the choice and tells its listeners", () => {
    const store = memory();
    const key = sheetTocKey(SCOPE_A, "doc-1");
    let told = 0;
    const stop = subscribeSheetToc(() => { told += 1; });
    expect(readSheetToc(key, () => store)).toBe(true);
    expect(setSheetToc(key, false, () => store)).toBe(false);
    expect(store.kept.get(key)).toBe("off");
    expect(readSheetToc(key, () => store)).toBe(false);
    setSheetToc(key, true, () => store);
    expect(told).toBe(2);
    stop();
    setSheetToc(key, false, () => store);
    expect(told).toBe(2);
    expect(store.kept.get(key)).toBe("off");
  });

  it("reads a kept choice after a reload, and another person's never", () => {
    const store = memory();
    store.setItem(sheetTocKey(SCOPE_A, "doc-1"), "off");
    expect(readSheetToc(sheetTocKey(SCOPE_A, "doc-1"), () => store)).toBe(false);
    expect(readSheetToc(sheetTocKey(SCOPE_B, "doc-1"), () => store)).toBe(true);
  });

  it("still switches on this page when storage is blocked, and does nothing without a key", () => {
    const blocked = () => { throw new Error("blocked"); };
    const key = sheetTocKey(SCOPE_A, "doc-1");
    expect(readSheetToc(key, blocked)).toBe(true);
    expect(setSheetToc(key, false, blocked)).toBe(false);
    expect(readSheetToc(key, blocked)).toBe(false);
    expect(readSheetToc(null)).toBe(false);
    expect(setSheetToc(null, true)).toBe(false);
  });
});

describe("SheetTocBox", () => {
  it("lists the numbered headings as buttons, the second level indented", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { onSelect: () => {}, lines: [
      { key: "h1", number: "1", title: "Uvod", level: 1 },
      { key: "h2", number: "1.1", title: "Ogledno potpoglavlje", level: 2 },
      { key: "h3", number: "2", title: "", level: 1 },
    ] }));
    expect(html).toContain('aria-label="Sadržaj na listu"');
    expect(html).toContain(">Sadržaj</h2>");
    // Three headings and the line to Literatura (prototype `jumpBib`).
    expect(html.match(/<button type="button"/g)).toHaveLength(4);
    expect(html).toMatch(/>1\.1\.<\/span><span class="[^"]*">Ogledno potpoglavlje<\/span>/);
    expect(html).toMatch(/>2\.<\/span><span class="[^"]*">Bez naslova<\/span>/);
    expect(html).not.toContain("·");
  });

  it("says the work has no headings yet", () => {
    const html = renderToStaticMarkup(createElement(SheetTocBox, { onSelect: () => {}, lines: [] }));
    expect(html).toContain("Rad još nema naslova.");
    // Only the line to Literatura (prototype `jumpBib`) is a button then.
    expect(html.match(/<button type="button"/g)).toHaveLength(1);
    expect(html).toContain(">Literatura<");
  });
});

describe("depth of the list on the sheet", () => {
  it("is three levels until the person picks fewer, kept per person and work", () => {
    const store = memory();
    const key = sheetTocKey(SCOPE_A, "doc-1");
    expect(readTocDepth(key, () => store)).toBe(3);
    setTocDepth(key, 1, () => store);
    resetSheetTocForTest();
    expect(readTocDepth(key, () => store)).toBe(1);
    expect(readTocDepth(sheetTocKey(SCOPE_B, "doc-1"), () => store)).toBe(3);
    expect(readSheetToc(key, () => store)).toBe(true);
  });

  it("leaves deeper headings out of the box, and its title opens the settings", () => {
    const lines = [{ key: "a", number: "1", title: "Uvod", level: 1 }, { key: "b", number: "1.1", title: "Cilj", level: 2 }];
    const html = renderToStaticMarkup(createElement(SheetTocBox, { lines, depth: 1, onSelect: () => {}, onSettings: () => {} }));
    expect(html).toContain("Uvod");
    expect(html).not.toContain("Cilj");
    expect(html).toContain('aria-haspopup="menu"');
  });
});
