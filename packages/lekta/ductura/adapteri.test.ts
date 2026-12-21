// Ductura adapteri: isti izlaz kao Lekta. Lektin put je Lektin kod s fetchImpl koji vraca Crossref
// odgovor; Ductura put je isti kod bez fetchImpl, s prijenosom kroz Ductura API (lazna ruta koja kao
// poslužiteljski proxy vraca isti Crossref odgovor). Ulazi su izmisljeni ili javni Crossref zapisi.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enrichWithCrossref } from "../src/citations/bibliography-enrichment.ts";
import { verifyReference, type ExistenceResult } from "../src/citations/verify-existence.ts";
import { getNetworkTransport, setNetworkTransport, type NetworkTransportKind } from "../src/config/network.ts";
import {
  CITATI_OPERACIJE,
  crossrefKrozDucturu,
  postaviDucturaAdaptere,
  ukloniDucturaAdaptere,
  upitIzCrossrefAdrese,
  type DucturaPoziv,
} from "./adapteri.ts";

type Odgovor = { status: number; tijelo: unknown } | "pad";

/** Izmisljeni Crossref: odgovor po adresi koju Lekta slaze. */
function izmisljeniCrossref(): Map<string, Odgovor> {
  const m = new Map<string, Odgovor>();
  const rad = (doi: string, naslov: string, prezime: string, godina: number) =>
    ({ DOI: doi, title: [naslov], author: [{ family: prezime, given: "Iva" }], issued: { "date-parts": [[godina]] }, "container-title": ["Izmisljeni casopis"] });
  m.set("https://api.crossref.org/works/10.5555%2Fizmisljeno.1", { status: 200, tijelo: { message: rad("10.5555/izmisljeno.1", "Ritam pisanja u seminarskim radovima", "Horvat", 2021) } });
  m.set("https://api.crossref.org/works/10.5555%2Fnema", { status: 404, tijelo: { message: "Resource not found." } });
  m.set("https://api.crossref.org/works/10.5555%2Fkvar", { status: 503, tijelo: null });
  m.set("https://api.crossref.org/works/10.5555%2Fpad", "pad");
  const upit = (biblio: string) => {
    const p = new URLSearchParams();
    p.set("query.bibliographic", biblio);
    p.set("rows", "5");
    p.set("select", "title,author,issued,DOI,updated-by");
    return `https://api.crossref.org/works?${p.toString()}`;
  };
  m.set(upit("Ritam pisanja u seminarskim radovima Horvat, Iva 2021"), { status: 200, tijelo: { message: { items: [rad("10.5555/izmisljeno.1", "Ritam pisanja u seminarskim radovima", "Horvat", 2021)] } } });
  m.set(upit("Biljeske o metodama citiranja Kovac, Ana 2019"), { status: 200, tijelo: { message: { items: [rad("10.5555/izmisljeno.2", "Biljeske o citiranju", "Kovac", 2019)] } } });
  m.set(upit("Potpuno drugi naslov bez pogotka Babic, Marko 2018"), { status: 200, tijelo: { message: { items: [rad("10.5555/izmisljeno.3", "Nesto sasvim drugo", "Juric", 2001)] } } });
  m.set(upit("Lokalni zbornik Hrvatske udruge za pisanje Matic, Luka 2017"), { status: 200, tijelo: { message: { items: [] } } });
  m.set(upit("Naslov koji ruši poslužitelj Peric, Ivo 2020"), { status: 500, tijelo: null });
  // Javni Crossref zapisi koje Lekta vec drzi kao fixture (povuceni, ispravljeni, obicni radovi).
  const dir = join(import.meta.dirname, "..", "tests", "fixtures", "crossref");
  for (const ime of readdirSync(dir)) {
    const f = JSON.parse(readFileSync(join(dir, ime), "utf8")) as { capture?: { url?: string; status?: number }; response?: unknown };
    if (f.capture?.url && f.capture.status) m.set(f.capture.url, { status: f.capture.status, tijelo: f.response });
  }
  return m;
}

const CROSSREF = izmisljeniCrossref();

/** Lektin put: fetchImpl izravno prema (izmisljenom) Crossrefu. */
const lektinFetch = async (url: string) => {
  const o = CROSSREF.get(url) ?? { status: 404, tijelo: { message: "Resource not found." } };
  if (o === "pad") throw new TypeError("mreza");
  return { ok: o.status >= 200 && o.status < 300, status: o.status, json: async () => o.tijelo };
};

/** Lazna Ductura ruta: poslužiteljski proxy slozi istu Crossref adresu iz upita i vrati isti odgovor. */
function laznaRuta() {
  const pozivi: { operacija: string; upit: Readonly<Record<string, string>> }[] = [];
  const poziv: DucturaPoziv = async (operacija, upit) => {
    pozivi.push({ operacija, upit });
    const adresa = upit.doi !== undefined
      ? `https://api.crossref.org/works/${encodeURIComponent(upit.doi)}`
      : `https://api.crossref.org/works?${new URLSearchParams(upit).toString()}`;
    const o = CROSSREF.get(adresa) ?? { status: 404, tijelo: { message: "Resource not found." } };
    if (o === "pad") throw new TypeError("mreza");
    return o;
  };
  return { poziv, pozivi };
}

const REFERENCE = [
  { doi: "10.5555/izmisljeno.1" },
  { doi: "10.5555/nema" },
  { doi: "10.5555/kvar" },
  { doi: "10.5555/pad" },
  { title: "Ritam pisanja u seminarskim radovima", authors: "Horvat, Iva", year: "2021" },
  { title: "Biljeske o metodama citiranja", authors: "Kovac, Ana", year: "2019" },
  { title: "Potpuno drugi naslov bez pogotka", authors: "Babic, Marko", year: "2018" },
  { title: "Lokalni zbornik Hrvatske udruge za pisanje", authors: "Matic, Luka", year: "2017" },
  { title: "Naslov koji ruši poslužitelj", authors: "Peric, Ivo", year: "2020" },
  { title: "" },
  { doi: "10.1538/expanim.54.1" },
];

beforeEach(() => ukloniDucturaAdaptere());
afterEach(() => ukloniDucturaAdaptere());

describe("provjera postojanja kroz Ductura API daje isti ishod kao Lekta", () => {
  it("za svaku referencu, i svaki verdikt ima svoj slucaj", async () => {
    const { poziv, pozivi } = laznaRuta();
    const lekta: ExistenceResult[] = [];
    for (const ref of REFERENCE) lekta.push(await verifyReference(ref, { fetchImpl: lektinFetch }));
    postaviDucturaAdaptere({ poziv });
    const ductura: ExistenceResult[] = [];
    for (const ref of REFERENCE) ductura.push(await verifyReference(ref));
    expect(ductura).toEqual(lekta);
    expect(new Set(lekta.map((r) => r.verdict))).toEqual(new Set(["found", "weak", "not-found", "not-indexed", "unchecked"]));
    expect(lekta.some((r) => r.retraction)).toBe(true);
    expect(pozivi.every((p) => p.operacija === CITATI_OPERACIJE.provjeraPostojanja)).toBe(true);
    expect(pozivi).toHaveLength(REFERENCE.length - 1); // prazan naslov ne salje nista, kao u Lekti
  });

  it("bez adaptera nista se ne salje i ishod je 'unchecked' (Lekta bez mreze)", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      expect(getNetworkTransport("crossref-existence")).toBeNull();
      expect(await verifyReference({ doi: "10.5555/izmisljeno.1" })).toEqual({ verdict: "unchecked" });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("prekinut zahtjev ne ide na rutu i daje 'unchecked', kao prekinut fetch u Lekti", async () => {
    const { poziv, pozivi } = laznaRuta();
    postaviDucturaAdaptere({ poziv });
    const c = new AbortController();
    c.abort();
    expect(await verifyReference({ doi: "10.5555/izmisljeno.1" }, { signal: c.signal })).toEqual({ verdict: "unchecked" });
    expect(pozivi).toEqual([]);
  });
});

describe("obogacivanje literature kroz Ductura API daje isti ishod kao Lekta", () => {
  it("isti kandidati, a bez privole nista", async () => {
    const ulazi = REFERENCE.map((fields, i) => ({ id: `r${i}`, fields }));
    const lekta = await enrichWithCrossref(ulazi, { consent: true, fetchImpl: lektinFetch });
    const { poziv, pozivi } = laznaRuta();
    postaviDucturaAdaptere({ poziv });
    expect(await enrichWithCrossref(ulazi, { consent: true })).toEqual(lekta);
    expect(lekta.length).toBeGreaterThan(2);
    expect(pozivi.every((p) => p.operacija === CITATI_OPERACIJE.obogacivanje)).toBe(true);
    const prije = pozivi.length;
    expect(await enrichWithCrossref(ulazi, { consent: false })).toEqual([]);
    expect(pozivi).toHaveLength(prije);
  });

  it("bez adaptera prazan popis (Lekta bez mreze)", async () => {
    expect(await enrichWithCrossref([{ id: "a", fields: { doi: "10.5555/izmisljeno.1" } }], { consent: true })).toEqual([]);
  });
});

describe("adapter prenosi samo Lektine Crossref adrese", () => {
  it("works/<doi> i works?upit, sve ostalo odbija bez poziva rute", async () => {
    expect(upitIzCrossrefAdrese("https://api.crossref.org/works/10.5555%2Fa%2Fb")).toEqual({ doi: "10.5555/a/b" });
    expect(upitIzCrossrefAdrese("https://api.crossref.org/works?query.bibliographic=x&rows=5")).toEqual({ "query.bibliographic": "x", rows: "5" });
    for (const los of ["https://zlo.example/works/10.1/a", "http://api.crossref.org/works/10.1/a", "https://api.crossref.org/members/1",
      "https://api.crossref.org/works", "https://api.crossref.org/works?rows=1&rows=2", "https://api.crossref.org/works/10.1?x=1",
      "https://api.crossref.org/works/%E0%A4%A", "https://api.crossref.org/works/10.1#a", "nije adresa", ""]) {
      expect(upitIzCrossrefAdrese(los), los).toBeNull();
    }
    const poziv = vi.fn<DucturaPoziv>();
    const prijenos = crossrefKrozDucturu(poziv, CITATI_OPERACIJE.provjeraPostojanja);
    const odgovor = await prijenos("https://zlo.example/works/10.1/a");
    expect(odgovor.ok).toBe(false);
    expect(await odgovor.json()).toBeNull();
    expect(poziv).not.toHaveBeenCalled();
  });

  it("status rute ide doslovno: 2xx je ok, 404 i 5xx nisu", async () => {
    for (const [status, ok] of [[200, true], [204, true], [404, false], [500, false], [302, false]] as const) {
      const prijenos = crossrefKrozDucturu(async () => ({ status, tijelo: { s: status } }), "op");
      const o = await prijenos("https://api.crossref.org/works/10.5555%2Fa");
      expect([o.ok, o.status, await o.json()]).toEqual([ok, status, { s: status }]);
    }
  });

  it("ukloni vraca sve na zatvoreno: mreza iskljucena, nikad Lektin zadani fetch", () => {
    postaviDucturaAdaptere({ poziv: laznaRuta().poziv });
    setNetworkTransport("domestic-corpus", (async () => ({ ok: true, status: 200, json: async () => ({}) })) as unknown as Parameters<typeof setNetworkTransport>[1]);
    ukloniDucturaAdaptere();
    for (const v of SVE_TOCKE) expect(getNetworkTransport(v), v).toBeNull();
  });
});

const SVE_TOCKE: readonly NetworkTransportKind[] = ["crossref-existence", "crossref-enrichment", "domestic-corpus", "tool-analytics"];

describe("zatvoreno od prvog uvoza", () => {
  it("zamjena config/network.ts: bez postavljenog prijenosa mreza je zatvorena i uz globalni fetch", async () => {
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn());
    try {
      const svjeza = await import("../src/config/network.ts");
      // Lekta bi ovdje vratila globalThis.fetch; Ductura zamjena vraca null za svaku vrstu.
      for (const v of SVE_TOCKE) expect(svjeza.getNetworkTransport(v), v).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("uvoz adaptera sve zatvara i kad je prijenos vec postavljen prije uvoza", async () => {
    vi.resetModules();
    const svjeza = await import("../src/config/network.ts");
    const prijenos = (async () => ({ ok: true, status: 200, json: async () => ({}) })) as unknown as Parameters<typeof svjeza.setNetworkTransport>[1];
    for (const v of SVE_TOCKE) svjeza.setNetworkTransport(v, prijenos);
    // Negativna kontrola: postavljeni prijenos je otvoren dok adapteri nisu uvezeni.
    expect(svjeza.getNetworkTransport("crossref-existence")).not.toBeNull();
    await import("./adapteri.ts");
    for (const v of SVE_TOCKE) expect(svjeza.getNetworkTransport(v), v).toBeNull();
  });

  it("postavljeni adapteri otvaraju samo Crossref; domaci korpus i analitika ostaju iskljuceni", () => {
    postaviDucturaAdaptere({ poziv: laznaRuta().poziv });
    expect(getNetworkTransport("crossref-existence")).not.toBeNull();
    expect(getNetworkTransport("crossref-enrichment")).not.toBeNull();
    expect(getNetworkTransport("domestic-corpus")).toBeNull();
    expect(getNetworkTransport("tool-analytics")).toBeNull();
  });
});
