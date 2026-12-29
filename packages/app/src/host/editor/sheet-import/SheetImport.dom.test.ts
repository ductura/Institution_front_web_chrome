// @vitest-environment jsdom
// TABLICA-XLSX-CSV-UVOZ-WEB: the import as a student drives it. Files and cells are invented.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SheetDocument } from "../../../../../editor-core/src/sheet/index.ts";
import SheetImport from "./SheetImport";
import { xlsxOf } from "./xlsx-fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

const start = (): SheetDocument => ({
  schemaVersion: 1, kind: "spreadsheet",
  sheets: [
    { id: "s1", name: "List1", rows: 3, columns: 2, cells: { A1: { value: "staro" } } },
    { id: "s2", name: "List2", rows: 1, columns: 1, cells: {} },
  ],
});

function mount(opts: { readOnly?: boolean; refuseAfter?: number; beforeReplace?: () => Promise<boolean> } = {}) {
  const state = { doc: start(), calls: 0 };
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => {
    root!.render(h(SheetImport, {
      getDocument: () => state.doc,
      beforeReplace: opts.beforeReplace ?? (async () => true),
      readOnly: opts.readOnly ?? false,
      onChange: (next: SheetDocument) => {
        state.calls += 1;
        if (opts.refuseAfter !== undefined && state.calls > opts.refuseAfter) return false;
        state.doc = next;
        return true;
      },
    }));
  });
  return state;
}

const pick = async (name: string, content: string | Uint8Array) => {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
  const file = new File([content as BlobPart], name);
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  for (let i = 0; i < 50 && document.body.textContent?.includes("Čitam"); i += 1) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
};
const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text);
const click = async (text: string) => { await act(async () => { button(text)!.click(); }); };

describe("SheetImport", () => {
  it("previews a CSV with what was changed on the way and writes it only after Uvezi", async () => {
    const state = mount();
    await pick("proracun.csv", "Naziv;Cijena\nOlovka;1,25\nSveska;12,5\n");
    expect(document.body.textContent).toContain("proracun.csv: 3 retka, 2 stupca, popunjenih ćelija: 6.");
    expect(document.body.textContent).toContain("Prvi redak izgleda kao zaglavlje");
    expect(document.body.textContent).toContain("zamjenjuje cijeli sadržaj lista „List1” (popunjenih ćelija: 1)");
    expect(state.calls).toBe(0);
    await click("Uvezi");
    expect(state.doc.sheets[0]).toEqual({
      id: "s1", name: "List1", rows: 3, columns: 2,
      cells: { A1: { value: "Naziv" }, B1: { value: "Cijena" }, A2: { value: "Olovka" }, B2: { value: 1.25 }, A3: { value: "Sveska" }, B3: { value: 12.5 } },
    });
    expect(state.doc.sheets[1]).toEqual(start().sheets[1]);
    expect(document.querySelector('[role="status"]')?.textContent).toBe("Uvezeno u list „List1”: 3 × 2.");
  });

  it("fills the sheet the student chose", async () => {
    const state = mount();
    await pick("a.csv", "x;y");
    const select = [...document.querySelectorAll("select")].find((s) => s.labels?.[0]?.textContent === "List u kojem se tablica zamjenjuje")!;
    await act(async () => { select.value = "s2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(document.body.textContent).toContain("List „List2” je prazan");
    await click("Uvezi");
    expect(state.doc.sheets[1]).toMatchObject({ rows: 1, columns: 2, cells: { A1: { value: "x" }, B1: { value: "y" } } });
    expect(state.doc.sheets[0]).toEqual(start().sheets[0]);
  });

  it("refuses a file over a limit with the reason and changes nothing", async () => {
    const state = mount();
    await pick("velika.csv", Array.from({ length: 201 }, (_, i) => `r${i}`).join("\n"));
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("Datoteka ima 201 redak, a tablica može imati najviše 200. Ništa nije uvezeno.");
    expect(button("Uvezi")).toBeUndefined();
    expect(state.calls).toBe(0);
    expect(state.doc).toEqual(start());
  });

  it("names a file that is not a table", async () => {
    const state = mount();
    await pick("slika.png", Uint8Array.from([0x89, 0x50, 0, 0x47]));
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("nije tablica");
    expect(state.calls).toBe(0);
  });

  it("asks which sheet of a workbook and reports merged cells and formulas", async () => {
    const state = mount();
    const bytes = await xlsxOf({
      sheets: [
        { name: "Sažetak", xml: `<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Prvi</t></is></c></row></sheetData>` },
        { name: "Podaci", xml: `<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Zbroj</t></is></c><c r="B1" t="inlineStr"><is><t>sakriveno</t></is></c></row><row r="2"><c r="A2"><f>1+2</f><v>3</v></c></row></sheetData><mergeCells><mergeCell ref="A1:B1"/></mergeCells>` },
      ],
      stored: true, // jsdom's Blob has no stream(); inflating is tested in xlsx.test.ts
    });
    await pick("knjiga.xlsx", bytes);
    expect(document.body.textContent).toContain("List u datoteci");
    const source = [...document.querySelectorAll("select")][0]!;
    await act(async () => { source.value = "1"; source.dispatchEvent(new Event("change", { bubbles: true })); });
    await click("Uvezi");
    expect(document.body.textContent).toContain("knjiga.xlsx · Podaci: 2 retka, 1 stupac, popunjenih ćelija: 2.");
    expect(document.body.textContent).toContain("Spojene ćelije (1) razdvojene su");
    expect(document.body.textContent).toContain("Formule (1) su uvezene i računaju se u tablici.");
    await click("Uvezi");
    expect(state.doc.sheets[0]!.cells).toEqual({ A1: { value: "Zbroj" }, A2: { value: null, formula: "=1+2" } });
  });

  it("says the import stopped half-way when the page refuses a change, never that it finished", async () => {
    const state = mount({ refuseAfter: 1 });
    await pick("a.csv", "a;b\n1;2\n3;4\n5;6");
    await click("Uvezi");
    expect(document.querySelector('[role="alert"]')?.textContent).toContain("Uvoz je prekinut");
    expect(document.body.textContent).not.toContain("Uvezeno u list");
    expect(state.calls).toBe(2);
  });

  it("draws no picker for a submitted work", () => {
    mount({ readOnly: true });
    expect(document.querySelector('input[type="file"]')).toBeNull();
    expect(document.querySelector('[role="status"]')?.textContent).toContain("predan");
  });
});

it("keeps the existing list and preview after a refused checkpoint and retries only on request", async () => {
  const beforeReplace = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const state = mount({ beforeReplace });
  await pick("zapis.csv", "novo;zapis");
  await click("Uvezi");
  expect(state.calls).toBe(0);
  expect(state.doc).toEqual(start());
  expect(document.body.textContent).toContain("zapis.csv");
  expect(document.querySelector('[role="alert"]')).not.toBeNull();
  await click("Uvezi");
  expect(beforeReplace).toHaveBeenCalledTimes(2);
  expect(state.doc.sheets[0]?.cells.A1).toEqual({ value: "novo" });
});

it("never applies a delayed plan to a newer document", async () => {
  let finish!: () => void;
  const beforeReplace = vi.fn(() => new Promise<boolean>(resolve => { finish = () => resolve(true); }));
  const state = mount({ beforeReplace });
  await pick("zapis.csv", "novo;zapis");
  await click("Uvezi");
  expect(state.calls).toBe(0);
  state.doc = start();
  state.doc.sheets[0]!.cells.A1 = { value: "dopuna" };
  await act(async () => finish());
  expect(state.calls).toBe(0);
  expect(state.doc.sheets[0]?.cells.A1).toEqual({ value: "dopuna" });
});

it("rejects an XLSX one byte over 2 MiB and previews the exact limit without changing the work", async () => {
  const state = mount();
  const max = 2 * 1024 ** 2;
  await pick("velika.xlsx", new Uint8Array(max + 1));
  expect(document.querySelector('[role="alert"]')?.textContent).toBe("Datoteka je veća od 2 MiB. Odaberite manju datoteku. Ništa nije uvezeno.");
  expect(button("Uvezi")).toBeUndefined();

  // Whitespace outside the row data pads the stored workbook without changing its cells.
  const workbook = (padding: number) => xlsxOf({ stored: true, sheets: [{
    name: "Podaci", xml: " ".repeat(padding) + '<sheetData><row r="1"><c r="A1"><v>7</v></c></row></sheetData>',
  }] });
  const bytes = await workbook(max - (await workbook(0)).length);
  expect(bytes.length).toBe(max);
  await pick("podaci.xlsx", bytes);
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(button("Uvezi")).toBeDefined();
  expect(state.calls).toBe(0);
  expect(state.doc).toEqual(start());
});
