// @vitest-environment jsdom
import { Blob as NodeBlob } from "node:buffer";
import { readFileSync } from "node:fs";
import { CompressionStream, DecompressionStream } from "node:stream/web";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { docxOf } from "../../../../../lekta/ductura/docx-proba.mjs";
import IzvjestajPage from "./IzvjestajPage";
import { LEKTA, type Door } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// WEB-LEKTA-DOCX: invented text only; the page runs Lekta's real analysis (jsdom has no Worker, so Lekta's own
// main-thread path runs, with the same result as its worker).
const docx = docxOf;
const WORK = ["Uvod", "Ogledni odlomak o mjerenju protoka vode u gradskom vodovodu.", "Zaključak"];

let root: Root | null = null;
let host: HTMLElement | null = null;
let sent = 0;
let stored = 0;
async function mount(door?: Door) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(IzvjestajPage, door ? { door } : {})); });
}
beforeEach(() => {
  sent = 0;
  stored = 0;
  // jsdom has no compression streams and its Blob has no stream(); Lekta's ZIP reader and writer use them.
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
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement | undefined;
const status = () => host!.querySelector('[role="status"]')?.textContent ?? "";
async function makeReport() {
  await act(async () => { button("Izradi izvještaj")!.click(); });
  await vi.waitFor(() => expect(status()).not.toMatch(/^Izrađujem|\(\d+ %\)$/), { timeout: 20_000 });
}

describe("Lektin izvještaj o radu", () => {
  it("makes the whole report of a chosen .docx in the browser: score, categories, findings, nothing sent or stored", async () => {
    await mount();
    await choose([await docx(WORK)]);
    await makeReport();
    const text = host!.textContent!;
    expect(text).toContain("Izvještaj");
    expect(text).toContain("Datoteka rad.docx, pravila:");
    expect(text).toContain("Ocjena usklađenosti");
    expect(text).toContain("Kategorije");
    expect(host!.querySelectorAll("section ul li, ul li").length).toBeGreaterThan(0);
    expect(text).toContain("Sve provjere");
    expect(text).toContain("Izvještaj je informativan");
    expect([sent, stored]).toEqual([0, 0]);
  }, 30_000);
  it("offers the finished report as a PDF through the browser's print window, with every check open (STE-LEK-1)", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    await mount();
    expect(button("Preuzmi kao PDF")).toBeUndefined();
    await choose([await docx(WORK)]);
    await makeReport();
    // Findings fold by severity, each with its count, and "Sve provjere" folds below them.
    const folds = () => [...host!.querySelectorAll("details")];
    expect(folds().length).toBeGreaterThan(1);
    expect(folds().slice(0, -1).every((d) => /\d+$/.test(d.querySelector("summary")!.textContent!))).toBe(true);
    expect(folds().every((d) => d.open)).toBe(false);
    await act(async () => { button("Preuzmi kao PDF")!.click(); });
    expect(print).toHaveBeenCalledTimes(1);
    expect(folds().every((d) => d.open)).toBe(true);
    expect([sent, stored]).toEqual([0, 0]);
  }, 30_000);
  it("comes back with the faculty study used last (STE-LEK-1)", async () => {
    await mount();
    const select = (name: string) => host!.querySelector(`select[name="${name}"]`) as HTMLSelectElement;
    const first = select("unit").value;
    const other = [...select("unit").options].find((o) => o.value !== first)!.value;
    let kept = "";
    vi.spyOn(Storage.prototype, "setItem").mockImplementation((_key, value) => { kept = value; });
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select("unit"), other);
      select("unit").dispatchEvent(new Event("change", { bubbles: true }));
    });
    const profile = select("profile").value;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => kept);
    act(() => root?.unmount());
    host?.remove();
    await mount();
    expect([select("unit").value, select("profile").value]).toEqual([other, profile]);
  });
  it("measures by the profile of the chosen faculty", async () => {
    await mount();
    const unit = host!.querySelector('select[name="unit"]') as HTMLSelectElement;
    expect(unit.options.length).toBeGreaterThan(5);
    const other = [...unit.options].find((o) => o.value !== unit.value)!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(unit, other.value);
      unit.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const profile = host!.querySelector('select[name="profile"]') as HTMLSelectElement;
    expect(profile.options.length).toBeGreaterThan(0);
    expect(profile.value).not.toBe("");
  });
  it("asks for the file before anything is read, and refuses another type by name", async () => {
    let read = 0;
    await mount({ ...LEKTA, analyze: async (...a) => { read += 1; return LEKTA.analyze(...a); } });
    await act(async () => { button("Izradi izvještaj")!.click(); });
    expect(status()).toBe("Odaberite datoteku rada.");
    await choose([new File(["%PDF"], "rad.pdf")]);
    await act(async () => { button("Izradi izvještaj")!.click(); });
    expect(status()).toBe("Datoteka rad.pdf nije u obliku .docx.");
    expect(read).toBe(0);
  });
  it("says a damaged .docx could not be read instead of showing an empty report", async () => {
    await mount();
    await choose([new File(["nije zip"], "rad.docx")]);
    await makeReport();
    expect(status()).toContain("Datoteka se nije mogla pročitati.");
    expect(host!.textContent).not.toContain("Ocjena usklađenosti");
  }, 30_000);
  it("stops a running report, drops its late result and stops it when the page closes", async () => {
    let cancelled = 0;
    let finish: (() => void) | null = null;
    const file = await docx(WORK);
    const door: Door = {
      ...LEKTA,
      analyze: (f, p, on) => new Promise((resolve) => { finish = () => { void LEKTA.analyze(f, p, on).then(resolve); }; }),
      cancel: () => { cancelled += 1; return true; },
    };
    await mount(door);
    await choose([file]);
    await act(async () => { button("Izradi izvještaj")!.click(); });
    await vi.waitFor(() => expect(button("Prekini")).toBeDefined());
    await act(async () => { button("Prekini")!.click(); });
    expect(status()).toContain("Izrada je prekinuta.");
    await act(async () => { finish!(); await new Promise((r) => setTimeout(r, 200)); });
    expect(host!.textContent).not.toContain("Ocjena usklađenosti");
    expect(cancelled).toBe(1);
    act(() => root?.unmount());
    root = null;
    expect(cancelled).toBe(2);
  }, 30_000);
  it("drops the shown report when the student chooses another file", async () => {
    await mount();
    await choose([await docx(WORK)]);
    await makeReport();
    expect(host!.textContent).toContain("Ocjena usklađenosti");
    await choose([await docx(WORK, "drugi.docx")]);
    expect(host!.textContent).not.toContain("Ocjena usklađenosti");
  }, 30_000);
});

describe("the page reaches no server and no storage", () => {
  it("has no request, storage or API client in its own code", () => {
    for (const name of ["IzvjestajPage.tsx", "model.ts", "routes.tsx", "../../../../../lekta/ductura/izvjestaj.mjs"]) {
      const code = readFileSync(new URL(name, import.meta.url), "utf8");
      expect(code, name).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|createApi|callMigrationRoute|WebSocket/);
    }
  });
});
