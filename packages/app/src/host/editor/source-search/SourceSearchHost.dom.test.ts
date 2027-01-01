// @vitest-environment jsdom
import { act, createElement, Fragment } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, beforeAll } from "vitest";

import { PdfReaderHost } from "../pdf-reader/PdfReaderHost";
import { SourceSearchHost } from "./SourceSearchHost";
import { preloadLazyParts } from "../../lazy-part";

beforeAll(preloadLazyParts);

const library = vi.hoisted(() => vi.fn());
vi.mock("@/client/api", async actual => ({ ...await actual<object>(), searchLibrary: library }));
const read = vi.fn();
vi.mock("@/client/source-notebook", () => ({ readSourceNotes: (...a: unknown[]) => read(...a), createSourceNote: vi.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLCanvasElement.prototype.getContext = (() => ({})) as never;

const SOURCE = { id: "11111111-1111-4111-8111-111111111111", label: "Autor (2020)" };
const texts = ["Uvod u temu.", "Vlast je narodna."];
const runsOf = (n: number) => [{ str: texts[n - 1]!, x: 20, y: 40, width: 200, height: 20 }];
const close = vi.fn(async () => undefined);
const pdf = (count = 2) => ({
  count,
  page: vi.fn(async (n: number) => ({ picture: { width: 400, height: 600, draw: vi.fn() }, runs: runsOf(n) })),
  text: vi.fn(async (n: number) => runsOf(((n - 1) % 2) + 1)),
  close,
});

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  read.mockResolvedValue({ kind: "ready", notes: [{ id: "n1", quote: "Narodna vlast.", note: null, page: "4" }] });
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.clearAllMocks(); });

const flush = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r)); }); };
async function mount(open: unknown = async () => pdf(), sources = [SOURCE]) {
  await act(async () => {
    root.render(createElement(Fragment, null,
      createElement(SourceSearchHost, { documentId: "d1", sources, supported: true, open: open as never }),
      createElement(PdfReaderHost, { documentId: "d1", editor: {} as never, sources, canInsert: false, supported: true, open: open as never })));
  });
  await act(async () => {
    const details = host.querySelector("details")!;
    details.open = true;
    details.dispatchEvent(new Event("toggle", { bubbles: true }));
  });
  await flush();
}
const panel = () => host.querySelector("details")!;
async function add(...names: string[]) {
  const input = panel().querySelector<HTMLInputElement>("input[type=file]")!;
  const files = names.map((name) => new File([new Uint8Array(4)], name, { type: name.endsWith(".pdf") ? "application/pdf" : "image/png" }));
  Object.defineProperty(input, "files", { value: files, configurable: true });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  await flush();
}
async function search(query: string) {
  const input = panel().querySelector<HTMLInputElement>("input:not([type=file])")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await flush();
}
const button = (label: string) => [...panel().querySelectorAll("button")].find((b) => b.textContent === label)!;

describe("SourceSearchHost", () => {
  it("reads nothing until it is opened", async () => {
    await act(async () => { root.render(createElement(SourceSearchHost, { documentId: "d1", sources: [SOURCE], supported: true })); });
    expect(read).not.toHaveBeenCalled();
  });

  it("searches the notes and every added PDF, and opens a hit on its page in the reader", async () => {
    await mount();
    await add("jedan.pdf", "dva.pdf");
    await search("narodna");
    expect(panel().textContent).toContain("Broj pogodaka: 3");
    expect(panel().textContent).toContain("Bilješka: Autor (2020), str. 4");
    expect(panel().textContent).toContain("PDF: dva.pdf, stranica 2 u PDF-u");
    await act(async () => { button("Otvori u čitaču").click(); });
    await flush();
    expect(host.querySelector("[data-testid=pdf-text-layer]")?.textContent).toBe("Vlast je narodna.");
    expect(host.textContent).toContain("Stranica 2 od 2");
  });

  it("refuses what is not a PDF, reports a PDF that cannot be read and still reads the next one", async () => {
    let calls = 0;
    await mount(async () => { if (++calls === 1) throw new Error("bad"); return pdf(); });
    await add("slika.png", "los.pdf", "dobar.pdf");
    expect(panel().textContent).toContain("slika.png: datoteka nije PDF.");
    expect(panel().textContent).toContain("los.pdf: PDF se ne može otvoriti.");
    await search("uvod");
    expect(panel().textContent).toContain("PDF: dobar.pdf, stranica 1 u PDF-u");
    expect(close).toHaveBeenCalled();
  });

  it("says when only the first pages of a long PDF are searched", async () => {
    await mount(async () => pdf(601));
    await add("velik.pdf");
    expect(panel().textContent).toContain("prvih 600 od 601 stranica");
  });

  it("drops a removed PDF from the results, and offers no reader without sources", async () => {
    await mount(undefined, []);
    await add("jedan.pdf");
    await search("uvod");
    expect(panel().textContent).toContain("jedan.pdf, stranica 1");
    expect(button("Otvori u čitaču")).toBeUndefined();
    await act(async () => { button("Ukloni iz pretrage").click(); });
    await flush();
    expect(panel().textContent).toContain("Nema pogodaka. Pokušajte s drugom riječi ili dodajte PDF.");
    await add("drugi.pdf");
    expect(panel().textContent).toContain("drugi.pdf, stranica 1");
    expect(panel().textContent).not.toContain("Nema pogodaka.");
  });

  it("explains how to retry an empty library search and waits for an explicit request", async () => {
    library.mockResolvedValue([]);
    await mount();
    await search("Nepoznato");
    const lookup = button("Pretraži zajedničku knjižnicu");
    await act(async () => lookup.click());
    expect(panel().textContent).toContain("Promijenite upit i ponovno pretražite knjižnicu.");
    await search("Drugi pojam");
    expect(panel().textContent).not.toContain("Promijenite upit");
    expect(library).toHaveBeenCalledOnce();
    expect(lookup.disabled).toBe(false);
  });

  it("does not pass a failed read of the notes off as no notes", async () => {
    read.mockResolvedValue({ kind: "unavailable" });
    await mount();
    expect(panel().querySelector("[role=alert]")?.textContent).toContain("Bilješke trenutačno nisu dostupne");
  });
});
