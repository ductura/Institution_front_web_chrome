// @vitest-environment jsdom
// NF-A-IZVJESCE-DEKANAT-WEB in the browser: react-dom/client over a stubbed fetch with invented answers; the states
// (loading, empty, error, denied), the year filter, the CSV of the same filter and axe.
import axe from "axe-core";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../../routes";
import { HostContext } from "../../../context";
import ThesisReportRoute from "./routes";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const report = (over: Record<string, unknown> = {}) => ({
  minimumGroup: 5,
  academicYears: [
    { academicYear: "2026/2027", works: 12, submitted: "<5", defended: null, courses: 7, activeAssignments: 5 },
    { academicYear: "2025/2026", works: 40, submitted: 30, defended: 22, courses: 9, activeAssignments: 6 },
  ],
  workTypes: [{ workType: "bachelor_thesis", works: 8, submitted: "<5", defended: null }],
  stages: [{ stage: "defended", works: 5 }],
  examTerms: [{ name: "Ogledni zimski rok", startsOn: "2027-02-01", works: "<5", defended: 6 }],
  ...over,
});
const EMPTY = report({ academicYears: [], workTypes: [], stages: [], examTerms: [] });
const error = (status: number, code: string) => Response.json({ error: code, code, messageKey: `errors.${code}`, status }, { status });

function stub(handler: (url: URL) => Response) {
  const urls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(new Request(String(input instanceof Request ? input.url : input), init).url, "http://localhost");
    urls.push(url.pathname + url.search);
    return handler(url);
  });
  return urls;
}
async function mount() {
  const page = PAGES.find((p) => p.path === "/ustanova/izvjesce-za-dekanat") as Page;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(ThesisReportRoute))); });
  await settle();
}
beforeEach(() => { (URL as unknown as { createObjectURL: unknown }).createObjectURL = () => "blob:x"; (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = () => undefined; });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; vi.unstubAllGlobals(); });
const text = () => host!.textContent ?? "";
const button = (label: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement | undefined;
const cells = (table: number) => [...host!.querySelectorAll("table")[table]!.querySelectorAll("tbody tr")].map((r) => [...r.querySelectorAll("th,td")].map((c) => c.textContent));

describe("Izvješće za dekanat", () => {
  it("prikazuje tablice i razlikuje broj, '<5' i 'x' uz legendu", async () => {
    const urls = stub(() => Response.json(report()));
    await mount();
    expect(urls).toEqual(["/api/v1/institution/thesis-overview/report"]);
    expect(host!.querySelector("h1")?.textContent).toBe("Izvješće za dekanat");
    expect(host!.querySelectorAll("table")).toHaveLength(4);
    expect(cells(0)[0]).toEqual(["2026/2027", "12", "<5", "x", "7", "5"]);
    expect(text()).toContain("<5: u skupini je manje od 5 radova");
    expect(text()).toContain("x: vrijednost je zadržana");
    expect(text()).toContain("Prazno polje");
    expect(text()).not.toMatch(/asistent|trošak|rizik|rang/i);
  });

  it("učitavanje se vidi prije odgovora", async () => {
    stub(() => new Response(null));
    stub(() => Response.json(report()));
    const page = PAGES.find((p) => p.path === "/ustanova/izvjesce-za-dekanat") as Page;
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
    act(() => { root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role: "admin", institution: null } }, createElement(ThesisReportRoute))); });
    expect(text()).toContain("Učitavanje izvješća");
    expect(host.querySelectorAll("table")).toHaveLength(0);
    await settle();
  });

  it("prazno izvješće kaže da nema podataka, a ne da je greška", async () => {
    stub(() => Response.json(EMPTY));
    await mount();
    expect(text()).toContain("Za odabir nema zbirnih podataka");
    expect(text()).not.toContain("trenutačno nije dostupno");
    expect(host!.querySelectorAll("table")).toHaveLength(0);
  });

  it("503 i neispravan oblik ne prikazuju djelomično izvješće i mogu se ponoviti", async () => {
    let calls = 0;
    stub(() => { calls += 1; return calls === 1 ? error(503, "unavailable") : calls === 2 ? Response.json({ minimumGroup: 5, academicYears: [] }) : Response.json(report()); });
    await mount();
    expect(text()).toContain("Izvješće trenutačno nije dostupno");
    expect(host!.querySelectorAll("table")).toHaveLength(0);
    expect(button("Preuzmi CSV")).toBeUndefined();
    await act(async () => { button("Pokušaj ponovno")!.click(); });
    await settle();
    expect(text()).toContain("Izvješće trenutačno nije dostupno");
    expect(host!.querySelectorAll("table")).toHaveLength(0);
    await act(async () => { button("Pokušaj ponovno")!.click(); });
    await settle();
    expect(host!.querySelectorAll("table")).toHaveLength(4);
  });

  it("403 je odbijeno: poruka o pristupu, bez tablica i bez naslova izvješća", async () => {
    stub(() => error(403, "forbidden"));
    await mount();
    expect(text()).toContain("Nemate pristup ovom prikazu");
    expect(host!.querySelectorAll("table")).toHaveLength(0);
    expect(host!.querySelectorAll("h1")).toHaveLength(1);
  });

  it("filtar godine čita izvješće te godine, a CSV traži isti filtar", async () => {
    const files: unknown[] = [];
    const urls = stub((u) => {
      if (u.pathname.endsWith("/csv")) return new Response("godina,radovi\n2025/2026,40\n", { headers: { "content-type": "text/csv" } });
      return Response.json(u.searchParams.get("academicYear") === "2025/2026" ? report({ academicYears: [report().academicYears[1]] }) : report());
    });
    (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (b) => { files.push(b); return "blob:x"; };
    await mount();
    const select = host!.querySelector("select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["", "2026/2027", "2025/2026"]);
    await act(async () => { select.value = "2025/2026"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
    expect(urls.at(-1)).toBe("/api/v1/institution/thesis-overview/report?academicYear=2025%2F2026");
    expect(cells(0)).toHaveLength(1);
    expect([...(host!.querySelector("select") as HTMLSelectElement).options].map((o) => o.value)).toEqual(["", "2026/2027", "2025/2026"]);
    await act(async () => { button("Preuzmi CSV")!.click(); });
    await settle();
    expect(urls.at(-1)).toBe("/api/v1/institution/thesis-overview/report/csv?academicYear=2025%2F2026");
    expect(files).toHaveLength(1);
    expect(text()).toContain("Datoteka je preuzeta");
  });

  it("neuspjelo preuzimanje kaže da datoteka nije dostupna i ne stvara datoteku", async () => {
    const files: unknown[] = [];
    stub((u) => (u.pathname.endsWith("/csv") ? error(503, "unavailable") : Response.json(report())));
    (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (b) => { files.push(b); return "blob:x"; };
    await mount();
    await act(async () => { button("Preuzmi CSV")!.click(); });
    await settle();
    expect(text()).toContain("Datoteka trenutačno nije dostupna");
    expect(files).toHaveLength(0);
    expect(host!.querySelectorAll("table")).toHaveLength(4);
  });
});

describe("Izvješće za dekanat: axe", () => {
  it("nema nalaza u stanju s podacima, praznom ni pogreškom", async () => {
    const run = async () => (await axe.run(host!, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } })).violations.map((v) => v.id);
    stub(() => Response.json(report()));
    await mount();
    expect(await run()).toEqual([]);
    act(() => root?.unmount()); host?.remove();
    stub(() => Response.json(EMPTY));
    await mount();
    expect(await run()).toEqual([]);
    act(() => root?.unmount()); host?.remove();
    stub(() => error(503, "unavailable"));
    await mount();
    expect(await run()).toEqual([]);
  });
});
