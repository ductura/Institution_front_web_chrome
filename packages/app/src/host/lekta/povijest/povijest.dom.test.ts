// @vitest-environment jsdom
import { Blob as NodeBlob } from "node:buffer";
import { readFileSync } from "node:fs";
import { CompressionStream, DecompressionStream } from "node:stream/web";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { docxOf } from "../../../../../lekta/ductura/docx-proba.mjs";
import PovijestPage from "./PovijestPage";
import { LEKTA, type Door } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// WEB-LEKTA-POVIJEST: invented text only; the page runs Lekta's real analysis (jsdom has no Worker, so Lekta's own
// main-thread path runs, with the same result as its worker).
const V1 = ["Uvod", "Izmišljeni odlomak o mjerenju protoka vode u gradskom vodovodu.", "Zaključak"];
const V2 = ["Uvod", "Izmišljeni odlomak o mjerenju protoka vode u gradskom vodovodu.", "Drugi izmišljeni odlomak o crpkama.", "Zaključak"];

let root: Root | null = null;
let host: HTMLElement | null = null;
let sent = 0;
let stored = 0;
async function mount(door?: Door) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(PovijestPage, door ? { door } : {})); });
}
beforeEach(() => {
  sent = 0;
  stored = 0;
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

async function choose(name: string, files: File[]) {
  const input = host!.querySelector(`input[name="${name}"]`) as HTMLInputElement;
  Object.defineProperty(input, "files", { configurable: true, value: files });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
}
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name) as HTMLButtonElement | undefined;
const status = (part: string) => host!.querySelector(`[role="status"][data-part="${part}"]`)?.textContent ?? "";
async function compareVersions() {
  await act(async () => { button("Usporedi verzije")!.click(); });
  await vi.waitFor(() => expect(status("versions")).not.toMatch(/^Verzija \d/), { timeout: 40_000 });
}
async function versions() {
  return [await docxOf(V1, "v1.docx"), await docxOf(V2, "v2.docx")].map((f, i) => new File([f], f.name, { lastModified: 1000 * (i + 1) }));
}

describe("Napredak kroz verzije rada", () => {
  it("measures the versions with Lekta in the browser, nothing sent or stored, and does not link works that carry no identity", async () => {
    await mount();
    await choose("versions", await versions());
    await compareVersions();
    const text = host!.textContent!;
    expect(text).toContain("Napredak");
    expect(text).toContain("1. v1.docx:");
    expect(text).toContain("2. v2.docx:");
    expect(text).toContain("Verzija 1 → verzija 2");
    // Without a title and with only generic headings Lekta cannot tell it is one work: no progress is claimed.
    expect(text).toContain("Čini se da nije isti rad.");
    expect(text).toContain("Ocjena kroz sve verzije ne prikazuje se");
    expect(text).not.toContain("Riješeno (");
    expect(text).toContain("Prikaz je informativan");
    expect([sent, stored]).toEqual([0, 0]);
  }, 60_000);
  it("shows the score path and the resolved, stayed, new and uncertain findings of two versions of one work", async () => {
    const snap = (name: string, outcomes: Record<string, "pass" | "fail" | "unmeasurable">) => ({
      id: name, documentGroupId: "povijest", profileId: "p1", rulesFingerprint: "r1", analysisContractVersion: "v1",
      findings: Object.entries(outcomes).map(([ruleId, outcome]) => ({ ruleId, scopeKey: null, outcome })),
    });
    const base = { generatedAt: "", fingerprint: { titleNorm: "izmisljeni naslov rada", authorNorm: "izmisljeni autor", headings: ["a", "b", "c"] }, checkTitles: { x: "Prored", y: "Margine", z: "Citati", w: "Naslovnica" } };
    const results: Record<string, Awaited<ReturnType<Door["analyze"]>>> = {
      "v1.docx": { ...base, fileName: "v1.docx", score: 60, snapshot: snap("v1", { x: "fail", y: "fail", z: "pass", w: "fail" }) },
      "v2.docx": { ...base, fileName: "v2.docx", score: 80, snapshot: snap("v2", { x: "pass", y: "fail", z: "fail", w: "unmeasurable" }) },
    };
    await mount({ ...LEKTA, analyze: async (f) => results[f.name]! });
    await choose("versions", await versions());
    await compareVersions();
    const text = host!.textContent!;
    expect(text).toContain("1. v1.docx: 60 od 100");
    expect(text).toContain("Prva verzija 60, zadnja 80, najbolja 80.");
    expect(text).toContain("Ocjena je porasla za 20 od prve verzije.");
    expect(text).toContain("Isti rad prema naslovu i poglavljima.");
    for (const group of ["Riješeno (1)", "Ostalo (1)", "Novo (1)", "Neizvjesno (1)"]) expect(text).toContain(group);
    const section = host!.querySelector('section[aria-label="Verzija 1 → verzija 2"]')!;
    expect([...section.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["Prored", "Margine", "Citati", "Naslovnica"]);
  }, 30_000);
  it("asks for two versions before anything is read, and refuses another type by name", async () => {
    let read = 0;
    await mount({ ...LEKTA, analyze: async (...a) => { read += 1; return LEKTA.analyze(...a); } });
    await act(async () => { button("Usporedi verzije")!.click(); });
    expect(status("versions")).toBe("Odaberite datoteke verzija rada.");
    await choose("versions", [await docxOf(V1, "v1.docx")]);
    await act(async () => { button("Usporedi verzije")!.click(); });
    expect(status("versions")).toBe("Odaberite barem dvije verzije rada.");
    await choose("versions", [await docxOf(V1, "v1.docx"), new File(["%PDF"], "v2.pdf")]);
    await act(async () => { button("Usporedi verzije")!.click(); });
    expect(status("versions")).toBe("Datoteka v2.pdf nije u obliku .docx.");
    expect(read).toBe(0);
  });
  it("names the damaged file instead of showing a comparison", async () => {
    await mount();
    await choose("versions", [await docxOf(V1, "v1.docx"), new File(["nije zip"], "v2.docx")]);
    await compareVersions();
    expect(status("versions")).toContain("Datoteka v2.docx nije se mogla pročitati.");
    expect(host!.textContent).not.toContain("Verzija 1 → verzija 2");
  }, 60_000);
  it("stops a running comparison, drops its late result and stops it when the page closes", async () => {
    let cancelled = 0;
    let finish: (() => void) | null = null;
    const files = await versions();
    const door: Door = {
      ...LEKTA,
      analyze: (f, p, on) => new Promise((resolve) => { finish = () => { void LEKTA.analyze(f, p, on).then(resolve); }; }),
      cancel: () => { cancelled += 1; return true; },
    };
    await mount(door);
    await choose("versions", files);
    await act(async () => { button("Usporedi verzije")!.click(); });
    await vi.waitFor(() => expect(button("Prekini")).toBeDefined());
    await act(async () => { button("Prekini")!.click(); });
    expect(status("versions")).toContain("Mjerenje je prekinuto.");
    await act(async () => { finish!(); await new Promise((r) => setTimeout(r, 200)); });
    expect(host!.textContent).not.toContain("Verzija 1 → verzija 2");
    expect(cancelled).toBe(1);
    act(() => root?.unmount());
    root = null;
    expect(cancelled).toBe(2);
  }, 30_000);
});

describe("Mentorovi komentari", () => {
  const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  async function withComments(): Promise<File> {
    const comments = `<w:comments ${W}><w:comment w:id="0" w:author="Mentor Izmišljeni"><w:p><w:r><w:t>Prored nije 1,5.</w:t></w:r></w:p></w:comment></w:comments>`;
    return docxOf(["Izmišljeni odlomak."], "rad.docx", [{ name: "word/comments.xml", xml: comments }]);
  }
  async function read() {
    await act(async () => { button("Pročitaj komentare")!.click(); });
    await vi.waitFor(() => expect(status("comments")).not.toBe("Čitam komentare…"), { timeout: 20_000 });
  }
  it("lists the comments as the student's tasks and marks one as addressed without claiming it was checked", async () => {
    await mount();
    await choose("commented", [await withComments()]);
    await read();
    expect(status("comments")).toBe("Pročitano komentara: 1.");
    const item = host!.querySelector('ul[aria-label="Zadaci iz mentorovih komentara"] li')!;
    expect(item.textContent).toContain("Prored nije 1,5.");
    expect(item.textContent).toContain("Autor komentara: Mentor Izmišljeni");
    expect(item.textContent).toContain("Otvoreno");
    expect(item.textContent).toContain("Lekta ovo nije provjerila");
    await act(async () => { button("Označi kao obrađeno")!.click(); });
    expect(host!.querySelector('ul[aria-label="Zadaci iz mentorovih komentara"] li')!.textContent).toContain("Označeno kao obrađeno");
    expect(host!.textContent).toContain("Lekta ne tvrdi da je primjedba mentora ispunjena");
    await act(async () => { button("Vrati u otvoreno")!.click(); });
    expect(host!.querySelector('ul[aria-label="Zadaci iz mentorovih komentara"] li')!.textContent).toContain("Otvoreno");
    expect([sent, stored]).toEqual([0, 0]);
  }, 30_000);
  it("says a file has no comments, and that a damaged file could not be read", async () => {
    await mount();
    await choose("commented", [await docxOf(V1)]);
    await read();
    expect(status("comments")).toBe("Ova datoteka nema Wordovih komentara.");
    await choose("commented", [new File(["nije zip"], "kvar.docx")]);
    await read();
    expect(status("comments")).toContain("Datoteka kvar.docx nije se mogla pročitati.");
    expect(host!.querySelector('ul[aria-label="Zadaci iz mentorovih komentara"]')).toBeNull();
  }, 30_000);
  it("asks for the file first", async () => {
    await mount();
    await act(async () => { button("Pročitaj komentare")!.click(); });
    expect(status("comments")).toBe("Odaberite datoteku s komentarima.");
  });
});

describe("the page reaches no server and no storage", () => {
  it("has no request, storage or API client in its own code", () => {
    for (const name of ["PovijestPage.tsx", "model.ts", "routes.tsx", "../../../../../lekta/ductura/povijest.mjs"]) {
      const code = readFileSync(new URL(name, import.meta.url), "utf8");
      expect(code, name).not.toMatch(/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|createApi|callMigrationRoute|WebSocket/);
    }
  });
});
