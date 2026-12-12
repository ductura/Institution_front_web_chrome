// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import IzvoriPage from "./IzvoriPage";
import { LEKTA, type Door } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// WEB-LEKTA-IZVORI: invented text only; the page runs Lekta's real comparison (jsdom has no Worker, so Lekta's own
// main-thread path runs, with the same result as its worker).
const SHARED = "izmišljena rečenica o mjerenju protoka vode u gradskom vodovodu tijekom ljetnih mjeseci pokazuje stabilan rast potrošnje";
// A .txt work is split into paragraphs at blank lines, as Lekta reads it (source-material-text.ts).
const WORK = `Uvodni odlomak bez ičega posebnog.\n\n${SHARED} u svim četvrtima grada.\n\nIzmjereno je 42 kW i 310 mm tijekom pokusa.`;
const SOURCE = `Izvještaj projekta.\n\n${SHARED} prema podacima iz 2024.\n\nSnaga iznosi 42 kW.`;

let root: Root | null = null;
let host: HTMLElement | null = null;
let sent = 0;
let stored = 0;
async function mount(door?: Door) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(IzvoriPage, door ? { door } : {})); });
}
beforeEach(() => {
  sent = 0;
  stored = 0;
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

async function choose(name: "work" | "sources", files: File[]) {
  const input = host!.querySelector(`input[name="${name}"]`) as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: files });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
}
async function typeWork(value: string) {
  const area = host!.querySelector('textarea[name="work-text"]') as HTMLTextAreaElement;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement | undefined;
async function compare() {
  await act(async () => { button("Usporedi s građom")!.click(); });
  await vi.waitFor(() => expect(host!.querySelector('[role="status"]')?.textContent).not.toBe("Uspoređujem rad s građom…"), { timeout: 10_000 });
}

describe("Provjera s vlastitim izvorima", () => {
  it("compares a chosen work with a source in the browser: the unquoted paragraph and the number the source lacks, nothing sent or stored", async () => {
    await mount();
    await choose("work", [new File([WORK], "rad.txt")]);
    await choose("sources", [new File([SOURCE], "izvjestaj.md")]);
    await compare();
    const text = host!.textContent!;
    expect(text).toContain("Rezultat usporedbe");
    expect(text).toContain("Uspoređeno s: izvjestaj.md");
    expect(text).toContain("Odlomak 2");
    expect(text).toContain("Poklapa se s datotekom izvjestaj.md");
    const outside = [...host!.querySelectorAll("li")].filter((li) => li.closest("details") === null).map((li) => li.textContent);
    expect(outside).toContain("Odlomak 3: 310 mm (broj s jedinicom)");
    expect(outside).not.toContain("Odlomak 3: 42 kW (broj s jedinicom)");
    expect(host!.querySelector("details")?.textContent).toContain("izvjestaj.md: „");
    expect(text).toContain("Poklapanje nije presuda");
    expect([sent, stored]).toEqual([0, 0]);
  });
  it("compares pasted text and says when nothing in it matches the source", async () => {
    await mount();
    await typeWork("Kratak odlomak.\nJoš jedan.");
    await choose("sources", [new File([SOURCE], "izvjestaj.md")]);
    await compare();
    expect(host!.textContent).toContain("Nema odlomaka koji se doslovno poklapaju s građom bez oznake navoda.");
    expect(host!.textContent).toContain("U radu nema brojki ni oznaka koje Lekta prepoznaje.");
    expect([sent, stored]).toEqual([0, 0]);
  });
  it("asks for the work and for a source before anything is read, and refuses a PDF by name", async () => {
    let read = 0;
    await mount({ ...LEKTA, paragraphsOf: async (f) => { read += 1; return LEKTA.paragraphsOf(f); } });
    await act(async () => { button("Usporedi s građom")!.click(); });
    expect(host!.textContent).toContain("Odaberite datoteku rada ili zalijepite njegov tekst.");
    await choose("work", [new File([WORK], "rad.txt")]);
    await act(async () => { button("Usporedi s građom")!.click(); });
    expect(host!.textContent).toContain("Odaberite barem jednu datoteku građe.");
    await choose("sources", [new File(["%PDF"], "clanak.pdf")]);
    await act(async () => { button("Usporedi s građom")!.click(); });
    expect(host!.textContent).toContain("Datoteka clanak.pdf nije u obliku .docx, .txt ili .md.");
    expect(read).toBe(0);
  });
  it("says a damaged .docx could not be read instead of showing an empty result", async () => {
    await mount();
    await choose("work", [new File(["nije zip"], "rad.docx")]);
    await choose("sources", [new File([SOURCE], "izvjestaj.md")]);
    await compare();
    expect(host!.textContent).toContain("Datoteke se nisu mogle pročitati.");
    expect(host!.textContent).not.toContain("Rezultat usporedbe");
  });
  it("stops a running comparison, drops its late result and stops it when the page closes", async () => {
    let cancelled = 0;
    let finish: (() => void) | null = null;
    const door: Door = {
      ...LEKTA,
      analyze: (p, s) => new Promise((resolve) => { finish = () => { void LEKTA.analyze(p, s).then(resolve); }; }),
      cancel: () => { cancelled += 1; return true; },
    };
    await mount(door);
    await typeWork(`${SHARED} u svim četvrtima grada.`);
    await choose("sources", [new File([SOURCE], "izvjestaj.md")]);
    await act(async () => { button("Usporedi s građom")!.click(); });
    await vi.waitFor(() => expect(button("Prekini usporedbu")).toBeDefined());
    await act(async () => { button("Prekini usporedbu")!.click(); });
    expect(host!.textContent).toContain("Usporedba je prekinuta.");
    await act(async () => { finish!(); await new Promise((r) => setTimeout(r, 50)); });
    expect(host!.textContent).not.toContain("Rezultat usporedbe");
    expect(cancelled).toBe(1);
    act(() => root?.unmount());
    root = null;
    expect(cancelled).toBe(2);
  });
  it("stops a running comparison when the student chooses other files, and shows no old result", async () => {
    let cancelled = 0;
    let finish: (() => void) | null = null;
    const door: Door = {
      ...LEKTA,
      analyze: (p, s) => new Promise((resolve) => { finish = () => { void LEKTA.analyze(p, s).then(resolve); }; }),
      cancel: () => { cancelled += 1; return true; },
    };
    await mount(door);
    await typeWork(`${SHARED} u svim četvrtima grada.`);
    await choose("sources", [new File([SOURCE], "izvjestaj.md")]);
    expect(cancelled).toBe(0);
    await act(async () => { button("Usporedi s građom")!.click(); });
    await vi.waitFor(() => expect(button("Prekini usporedbu")).toBeDefined());
    await choose("sources", [new File([SOURCE], "drugi.md")]);
    expect(cancelled).toBe(1);
    await act(async () => { finish!(); await new Promise((r) => setTimeout(r, 50)); });
    expect(host!.textContent).not.toContain("Rezultat usporedbe");
    expect(button("Prekini usporedbu")).toBeUndefined();
  });
});

describe("the page reaches no server and no storage", () => {
  it("has no request, storage or API client in its own code", () => {
    for (const name of ["IzvoriPage.tsx", "model.ts", "routes.tsx", "../../../../../lekta/ductura/izvori.mjs"]) {
      const code = readFileSync(new URL(name, import.meta.url), "utf8");
      expect(code, name).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|createApi|callMigrationRoute|WebSocket/);
    }
  });
});
