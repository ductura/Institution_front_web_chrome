// Zajedničko za obje provjere: otvaranje zaslona (stvarni stog ili postojeći lažni poslužitelj), koraci iz opisa i zapis.
import { readFileSync } from "node:fs";

import { type APIRequestContext, type Browser, type BrowserContext, type Locator, type Page, type Request, type Route, type TestInfo } from "@playwright/test";

import { signInThroughPreloader, type SeedAccount } from "../../e2e/sistem/student";
import { settle } from "../../packages/app/e2e/a11y/check";
import { generatedServer } from "../../packages/app/e2e/viz/server";
import { FIKSNI_DATUM, type Scenarij } from "../../packages/app/test-fakes/viz-scenariji";
import { izvuci, kontrola, popuni } from "./pravila.mjs";
import { stanje } from "./strana.mjs";

export type Korak = Partial<Record<"klikni" | "upisi" | "odaberi" | "ukljuci" | "iskljuci" | "pritisni" | "cekaj" | "tekst" | "vrijednost", string>>;
export type Trajno = { tekst?: string; kontrola?: string; ukljuceno?: boolean; vrijednost?: string };
export type Radnja = { ime: string; pripremi?: Korak[]; koraci: Korak[]; zahtjev: string; trajno: Trajno; uTijelu?: false };
export type Opis = {
  ime: string; uloga: "student" | "teacher" | "institution_admin"; putanja: string; opseg?: string;
  vrijednosti?: Record<string, { iz: string; polje: string }>; radnje?: Radnja[];
  bezUcinka?: { kontrola: string; razlog: string }[]; tihaCitanja?: { zahtjev: string; razlog: string }[]; stanja?: { ime: string; koraci: Korak[] }[];
};
export type Vrijednosti = Record<string, string>;

export const opis = JSON.parse(readFileSync(process.env.UZOR_OPIS!, "utf8")) as Opis;
export const naStogu = process.env.UZOR_POSLUZITELJ === "stog";
export const opseg = opis.opseg ?? "main";
const RACUN: Record<Opis["uloga"], SeedAccount> = { student: "demo-student", teacher: "demo-teacher", institution_admin: "sim:nastavnik:demo-admin@demo.ductus.test" };
/** Čitanja na kojima stoji ljuska i sesija, a ne zaslon: u kvarovima ostaju ispravna (kao u viz-scenariji.ts). */
export const SESIJA = /^\/api\/v1\/(me|status|app-state|profile\/interface-locale|auth\/.*)$/;

export const zapisi = (info: TestInfo, vrsta: "nalaz" | "neprovjereno" | "napomena" | "izvedeno", tekst: string) => { info.annotations.push({ type: vrsta, description: tekst }); };
/** Test pada kad ima nalaza ili nečega što nije dosegnuto. */
export function zakljuci(info: TestInfo) {
  const lose = info.annotations.filter((a) => a.type === "nalaz" || a.type === "neprovjereno");
  if (lose.length > 0) throw new Error(lose.map((a) => a.description).join("\n"));
}

/** Prati zahtjeve prema /api/v1 i neuhvaćene greške jedne stranice. */
export class Promet {
  readonly svi: { metoda: string; putanja: string; tijelo: string; status: number | null }[] = [];
  readonly greske: string[] = [];
  private zadnje = Date.now();
  private readonly otvoreni = new Set<Request>();
  constructor(private readonly page: Page) {
    const zapisi = new Map<Request, (typeof this.svi)[number]>();
    page.on("pageerror", (e) => this.greske.push(e.message.split("\n")[0]!));
    // Greška koju uhvati React (zaslon s porukom o kvaru) vidi se samo u konzoli.
    page.on("console", (p) => { if (p.type() === "error" && !p.text().startsWith("Failed to load resource")) this.greske.push(`konzola: ${p.text().replaceAll(/%\w/g, "").trim().split("\n")[0]!.slice(0, 160)}`); });
    page.on("request", (r) => {
      const { pathname } = new URL(r.url());
      if (!pathname.startsWith("/api/v1/")) return;
      const z = { metoda: r.method(), putanja: pathname, tijelo: r.postData() ?? "", status: null };
      this.svi.push(z); zapisi.set(r, z); this.otvoreni.add(r); this.zadnje = Date.now();
    });
    const kraj = (r: Request) => { if (this.otvoreni.delete(r)) this.zadnje = Date.now(); };
    page.on("response", (r) => { const z = zapisi.get(r.request()); if (z !== undefined) z.status = r.status(); });
    page.on("requestfinished", kraj); page.on("requestfailed", kraj);
  }
  /** Bez otvorenih zahtjeva `tiho` ms i bez pomicanja na stranici; false ako se ne smiri. */
  async mirno(tiho = 250, najvise = 12_000) {
    const kraj = Date.now() + najvise;
    while (Date.now() < kraj) {
      if (this.otvoreni.size === 0 && Date.now() - this.zadnje >= tiho) {
        await settle(this.page);
        if (this.otvoreni.size === 0 && Date.now() - this.zadnje >= tiho) return true;
      }
      await this.page.waitForTimeout(50);
    }
    return false;
  }
}

/** Presretač jednog zahtjeva; `undefined` znači da odgovara lažni poslužitelj scenarija. */
export type Presretni = (route: Route, putanja: string, odgovori: () => Promise<void>) => Promise<unknown> | undefined;
type Lazni = { scenarij?: Scenarij; presretni?: Presretni; mijenjaj?: (tijelo: unknown) => unknown; putanja?: string };

/** Prvi posjet otvara vodič preko zaslona; označen je kao viđen, kao u ostalim testovima. */
const bezVodica = (kontekst: BrowserContext) => kontekst.addInitScript(() => {
  localStorage.setItem("ductura.home.v1", JSON.stringify({ intro: "done", "intro-teacher": "done", "intro-admin": "done" }));
});

export async function vrijednostiZaslona(dohvati: (putanja: string) => Promise<unknown>): Promise<Vrijednosti> {
  const v: Vrijednosti = {};
  for (const [ime, { iz, polje }] of Object.entries(opis.vrijednosti ?? {})) v[ime] = izvuci(await dohvati(iz), polje);
  return v;
}

let puni: ReturnType<typeof generatedServer> | undefined;
/** Otvara zaslon uz lažni poslužitelj iz e2e/viz (isti ugovor i isti podaci kao ostali testovi). */
export async function otvoriLazno(browser: Browser, { scenarij = "puno", presretni, mijenjaj, putanja = opis.putanja }: Lazni = {}, sirina = 1440, cekaj = true) {
  const kontekst = await browser.newContext({ viewport: { width: sirina, height: sirina < 600 ? 800 : 900 } });
  await bezVodica(kontekst);
  const page = await kontekst.newPage();
  const promet = new Promet(page);
  const server = generatedServer(scenarij);
  // Id-jevi putanje uvijek su iz punog scenarija; prazan nema iz čega uzeti kolegij ili zadatak.
  const izvor = scenarij === "puno" ? server : (puni ??= generatedServer("puno"));
  const v = await vrijednostiZaslona(async (p) => { const o = izvor.answer(opis.uloga, "GET", p); return o === "hang" ? null : JSON.parse(o.body ?? "null") as unknown; });
  await page.clock.setFixedTime(new Date(FIKSNI_DATUM));
  await page.route("**/api/v1/**", (route) => {
    const r = route.request();
    const { pathname } = new URL(r.url());
    const odgovori = async () => {
      const o = server.answer(opis.uloga, r.method(), pathname, r.postData());
      if (o === "hang") return;
      const tijelo = mijenjaj && r.method() === "GET" && o.status === 200 && o.contentType === "application/json" ? JSON.stringify(mijenjaj(JSON.parse(o.body ?? "null"))) : o.body;
      await route.fulfill({ ...o, body: tijelo });
    };
    return (SESIJA.test(pathname) ? undefined : presretni?.(route, pathname, odgovori)) ?? odgovori();
  });
  await page.goto(`/aplikacija${popuni(putanja, v)}`);
  if (cekaj) await spremno(page, promet);
  return { kontekst, page, promet };
}

/** Prijava kroz Preloader i lažni AAI@EduHr, kao u e2e/sistem. */
export async function prijaviNaStog(browser: Browser) {
  const kontekst = await browser.newContext();
  const page = await kontekst.newPage();
  await signInThroughPreloader(page, RACUN[opis.uloga]);
  const v = await vrijednostiZaslona((p) => procitaj(kontekst.request, p));
  return { kontekst, page, v };
}
async function procitaj(zahtjevi: APIRequestContext, putanja: string) {
  const o = await zahtjevi.get(putanja);
  if (!o.ok()) throw new Error(`GET ${putanja}: HTTP ${o.status()}`);
  return o.json() as Promise<unknown>;
}

/** Prazan preglednik s istom sesijom: prenose se samo kolačići poslužitelja (httpOnly), ništa što je zapisala stranica. */
export async function prazanPreglednik(browser: Browser, od: BrowserContext) {
  const kontekst = await browser.newContext({ storageState: { cookies: (await od.cookies()).filter((c) => c.httpOnly), origins: [] } });
  await bezVodica(kontekst);
  return kontekst;
}

/** Čeka da ulazni zaslon nestane, sadržaj se pojavi i zahtjevi stanu. */
export async function spremno(page: Page, promet: Promet) {
  await page.locator(opseg).first().waitFor({ state: "visible", timeout: 20_000 }).catch(() => undefined);
  await page.locator("[data-ulaz]").waitFor({ state: "detached", timeout: 10_000 }).catch(() => undefined);
  await page.getByRole("status", { name: /Učitavam|Prijavljujem/ }).first().waitFor({ state: "detached", timeout: 8_000 }).catch(() => undefined);
  await promet.mirno();
  // Dio zaslona može se učitati i nakon zadnjeg zahtjeva (zasebna skripta); tek što ostane i nakon 6 s je beskrajno.
  for (const kraj = Date.now() + 6_000; Date.now() < kraj && (await procitajStanje(page)).ucitava.length > 0; ) await promet.mirno(400, 1_500);
}

export const procitajStanje = (page: Page) => page.evaluate(stanje, opseg);

export function lokator(page: Page, zapis: string, v: Vrijednosti): Locator {
  const { uloga, ime, redni } = kontrola(popuni(zapis, v));
  const l = uloga === "css" ? page.locator(ime) : page.getByRole(uloga as Parameters<Page["getByRole"]>[0], { name: ime, exact: true });
  return redni === null ? l : l.nth(redni - 1);
}

/** Izvodi korake; greška imenuje kontrolu koja nije dostupna i korak prije nje, jer on obično nije ništa napravio. */
export async function izvedi(page: Page, koraci: readonly Korak[], v: Vrijednosti) {
  let prije = "otvaranja zaslona";
  for (const k of koraci) {
    const [vrsta, cilj] = Object.entries(k).find(([x]) => x !== "tekst" && x !== "vrijednost") as [keyof Korak, string];
    const mjera = { timeout: 5_000 };
    try {
      if (vrsta === "pritisni") await page.keyboard.press(cilj);
      else if (vrsta === "cekaj") await page.getByText(popuni(cilj, v)).first().waitFor({ state: "visible", ...mjera });
      else {
        const l = lokator(page, cilj, v);
        if (vrsta === "klikni") await l.click(mjera);
        if (vrsta === "upisi") await l.fill(popuni(k.tekst!, v), mjera);
        if (vrsta === "odaberi") await l.selectOption({ label: popuni(k.vrijednost!, v) }, mjera);
        if (vrsta === "ukljuci" || vrsta === "iskljuci") await l.setChecked(vrsta === "ukljuci", mjera);
      }
    } catch (e) {
      const razlog = /strict mode/.test(String(e)) ? "ima ih više, dodaj redni broj [n]" : "nije dostupno u 5 s";
      throw new Error(`korak „${vrsta} ${popuni(cilj, v)}”: ${razlog} (nakon ${prije})`);
    }
    prije = `koraka „${vrsta} ${popuni(cilj, v)}”`;
  }
  return prije;
}

/** Izvodi poslove usporedno, najviše `n` odjednom. */
export async function bazen<T>(poslovi: readonly T[], n: number, radi: (posao: T) => Promise<void>) {
  const red = [...poslovi];
  await Promise.all(Array.from({ length: n }, async () => { for (let p = red.shift(); p !== undefined; p = red.shift()) await radi(p); }));
}
