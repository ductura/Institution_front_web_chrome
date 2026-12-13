// @vitest-environment jsdom
import { Blob as NodeBlob } from "node:buffer";
import { CompressionStream, DecompressionStream } from "node:stream/web";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { readZip, writeZip } from "../../../../../lekta/src/repair/zip-codec";
import PopravakPage from "./PopravakPage";
import { LEKTA, type Door } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// WEB-LEKTA-POPRAVAK: invented text only; the page runs Lekta's real analysis and repair (jsdom has no Worker, so
// Lekta's own main-thread path runs, with the same result as its worker).
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const TEXTS = ["Uvod", "Izmišljeni odlomak o mjerenju protoka vode u gradskom vodovodu.", "Zaključak"];
const PROFILE = "adu-montaza-diplomski";
const enc = (s: string) => new TextEncoder().encode(s);

async function docx(name = "rad.docx"): Promise<File> {
  const p = (t: string) => `<w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p>`;
  const body = `${p(TEXTS[0]!)}<w:p/><w:p/><w:p/>${p(TEXTS[1]!)}<w:p/><w:p/>${p(TEXTS[2]!)}`;
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1000" w:bottom="1000" w:left="1000"/></w:sectPr></w:body></w:document>`;
  const ct = '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
  const rels = '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
  const bytes = await writeZip([{ name: "[Content_Types].xml", data: enc(ct) }, { name: "_rels/.rels", data: enc(rels) }, { name: "word/document.xml", data: enc(xml) }]);
  return new File([bytes], name);
}

let root: Root | null = null;
let host: HTMLElement | null = null;
let sent = 0;
let stored = 0;
let saved: { blob: Blob; name: string }[] = [];
async function mount(door?: Door) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(PopravakPage, door ? { door } : {})); });
  // The shared download makes an object URL and clicks a link; jsdom has neither, so the file is captured here.
  (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (blob) => { saved.push({ blob, name: "" }); return "blob:izmisljeno"; };
  (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { saved[saved.length - 1]!.name = this.download; });
}
beforeEach(() => {
  sent = 0;
  stored = 0;
  saved = [];
  vi.stubGlobal("Blob", NodeBlob);
  vi.stubGlobal("CompressionStream", CompressionStream);
  vi.stubGlobal("DecompressionStream", DecompressionStream);
  vi.stubGlobal("fetch", async () => { sent += 1; return new Response("{}"); });
  vi.stubGlobal("XMLHttpRequest", class { constructor() { sent += 1; } });
  vi.stubGlobal("indexedDB", { open: () => { stored += 1; return {}; } });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { stored += 1; });
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function choose(files: File[]) {
  const input = host!.querySelector('input[name="work"]') as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: files });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
}
async function pickProfile(id: string) {
  const profiles = LEKTA.profiles();
  const unit = host!.querySelector('select[name="unit"]') as HTMLSelectElement;
  const set = (el: HTMLSelectElement, value: string) => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  await act(async () => { set(unit, profiles.find((p) => p.id === id)!.unitId); });
  await act(async () => { set(host!.querySelector('select[name="profile"]') as HTMLSelectElement, id); });
}
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement | undefined;
const status = () => host!.querySelector('[role="status"]')?.textContent ?? "";
const settled = () => expect(status()).not.toMatch(/^(Pregledavam|Popravljam|Provjeravam)|\(\d+ %\)$/);

describe("Lektin popravak oblika rada", () => {
  it("checks the form, repairs it, and gives the repaired copy as a download with every sentence unchanged; nothing sent or stored", async () => {
    const original = await docx();
    await mount();
    await pickProfile(PROFILE);
    await choose([original]);
    await act(async () => { button("Pregledaj oblik")!.click(); });
    await vi.waitFor(() => { expect(button("Popravi oblik")).toBeDefined(); }, { timeout: 20_000 });
    expect(host!.textContent).toContain("Što Lekta može popraviti");
    expect(host!.textContent).toContain("Naslovnicu, citate, literaturu i rečenice Lekta ne dira.");

    await act(async () => { button("Popravi oblik")!.click(); });
    await vi.waitFor(() => { expect(button("Preuzmi popravljenu datoteku")).toBeDefined(); }, { timeout: 30_000 });
    expect(host!.textContent).toContain("Popravak je gotov");
    expect(host!.textContent).toMatch(/Ocjena usklađenosti prije: \d+, poslije: \d+/);
    expect(host!.textContent).toContain("Wordova polja osvježite u Wordu");

    await act(async () => { button("Preuzmi popravljenu datoteku")!.click(); });
    expect(saved).toHaveLength(1);
    expect(saved[0]!.name).toBe("rad-popravljeno.docx");
    const repaired = new Uint8Array(await new Response(saved[0]!.blob).arrayBuffer());
    const entry = (await readZip(repaired)).find((e) => e.name === "word/document.xml")!;
    const after = new TextDecoder().decode(entry.data);
    expect(after).not.toContain('w:top="1000"');
    expect([...after.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((m) => m[1])).toEqual(TEXTS.slice(0, 3));
    // The chosen file itself is untouched.
    const orig = (await readZip(new Uint8Array(await original.arrayBuffer()))).find((e) => e.name === "word/document.xml")!;
    expect(new TextDecoder().decode(orig.data)).toContain('w:top="1000"');
    expect([sent, stored]).toEqual([0, 0]);
  }, 60_000);

  it("asks for the file before anything is read, and refuses another type by name", async () => {
    let read = 0;
    await mount({ ...LEKTA, plan: async (...a) => { read += 1; return LEKTA.plan(...a); } });
    await act(async () => { button("Pregledaj oblik")!.click(); });
    expect(status()).toBe("Odaberite datoteku rada.");
    await choose([new File(["%PDF"], "rad.pdf")]);
    await act(async () => { button("Pregledaj oblik")!.click(); });
    expect(status()).toBe("Datoteka rad.pdf nije u obliku .docx.");
    expect(read).toBe(0);
  });

  it("says a damaged .docx could not be read instead of offering a repair", async () => {
    await mount();
    await choose([new File(["nije zip"], "rad.docx")]);
    await act(async () => { button("Pregledaj oblik")!.click(); });
    await vi.waitFor(settled, { timeout: 20_000 });
    expect(status()).toContain("Datoteka se nije mogla pročitati.");
    expect(button("Popravi oblik")).toBeUndefined();
    expect(button("Preuzmi popravljenu datoteku")).toBeUndefined();
  }, 30_000);

  it("offers nothing to repair and no download when the work already fits", async () => {
    const door: Door = { ...LEKTA, plan: async (f, p, on, c) => ({ ...(await LEKTA.plan(f, p, on, c)), items: [] }) };
    await mount(door);
    await choose([await docx()]);
    await act(async () => { button("Pregledaj oblik")!.click(); });
    await vi.waitFor(() => { expect(host!.textContent).toContain("Lekta nije našla oblik"); }, { timeout: 20_000 });
    expect(button("Popravi oblik")).toBeUndefined();
  }, 30_000);

  it("refuses to offer a file whose package would not be sound", async () => {
    const door: Door = { ...LEKTA, apply: async () => ({ docxBytes: new Uint8Array(), changelog: [], skipped: [], skippedReasons: {}, integrityFailure: { part: "word/document.xml", problem: "izmišljen kvar" } }) };
    await mount(door);
    await pickProfile(PROFILE);
    await choose([await docx()]);
    await act(async () => { button("Pregledaj oblik")!.click(); });
    await vi.waitFor(() => { expect(button("Popravi oblik")).toBeDefined(); }, { timeout: 20_000 });
    await act(async () => { button("Popravi oblik")!.click(); });
    await vi.waitFor(() => { expect(status()).toContain("izmišljen kvar"); }, { timeout: 20_000 });
    expect(button("Preuzmi popravljenu datoteku")).toBeUndefined();
    expect(saved).toHaveLength(0);
  }, 30_000);

  it("stops a running check, drops its late result and stops it when the page closes", async () => {
    let cancelled = 0;
    let finish: (() => void) | null = null;
    const file = await docx();
    const door: Door = {
      ...LEKTA,
      plan: (f, p, on) => new Promise((resolve) => { finish = () => { void LEKTA.plan(f, p, on).then(resolve); }; }),
      cancel: () => { cancelled += 1; return true; },
    };
    await mount(door);
    await choose([file]);
    await act(async () => { button("Pregledaj oblik")!.click(); });
    await vi.waitFor(() => expect(button("Prekini")).toBeDefined());
    await act(async () => { button("Prekini")!.click(); });
    expect(status()).toBe("Prekinuto. Ništa nije zapisano.");
    expect(cancelled).toBe(1);
    await act(async () => { finish!(); await new Promise((r) => setTimeout(r, 1500)); });
    expect(status()).toBe("Prekinuto. Ništa nije zapisano.");
    expect(host!.textContent).not.toContain("Što Lekta može popraviti");
    act(() => root?.unmount());
    root = null;
    expect(cancelled).toBe(2);
  }, 30_000);
});
