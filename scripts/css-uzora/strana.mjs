// Jedna strana usporedbe (uzor ili naš zaslon): otvaranje, koraci, smirivanje i snimanje stanja.
// Vrijeme u stranici stoji i pomiče se samo iz koraka, pa ishod ne ovisi o brzini računala.
import { isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { animacije, fokusirani, kontrole, odMisa, pokazivac, pomicni, popisi, postavljena, skripte, smiri, stabla, stilovi, tekstovi, tocka, uvod, vidljiviTekst, zaboraviPrijelaze } from "./popis.mjs";
import { dirnuti, mete, osjetljivi, pokusaji, pravila, slusaciIzvana } from "./pravila.mjs";
import { jeRazvojna } from "./aplikacija.mjs";
import { posluzi } from "./posluzitelj.mjs";

export const REPO = fileURLToPath(new URL("../..", import.meta.url));
const VISINA = { 400: 844 };
const CEKAJ = 30_000;
/** Koliko vremena stranice prođe nakon svakog koraka. */
const NAKON_KORAKA = 600;

/** Mrežna adresa ostaje, a lokalna datoteka dobiva svoj poslužitelj. */
export async function pripremiAdresu({ adresa, mapa }) {
  if (/^https?:/.test(adresa)) return { adresa, otisak: () => null, zatvori: async () => {} };
  const [, putanja, ostalo] = /^([^?#]*)(.*)$/s.exec(adresa);
  const puna = (p) => (isAbsolute(p) ? p : join(REPO, p));
  const { osnova, otisak, zatvori } = await posluzi(puna(putanja), mapa && puna(mapa));
  return { adresa: osnova + ostalo, otisak, zatvori };
}

const poruka = (e) => String(e.message ?? e).split("\n")[0];
/** Greške dviju strana uspoređuju se bez adrese, jer se ona uvijek razlikuje. */
const bezAdrese = (t) => t.replace(/https?:\/\/[^\s"')]+/g, (x) => x.split(/[?#]/)[0].split("/").pop() || "/").split("\n")[0];

export class Strana {
  /** Stranicu daje razvojni poslužitelj, a ne gotova izgradnja. */
  razvojna = false;
  #kontekst; #dogadaji = []; #konzola = []; #uTijeku = new Set(); #mis = null; #pocetak = null;

  /**
   * @param {import("@playwright/test").Browser} preglednik
   * @param {{ adresa: string, cekaj?: string, priprema?: string }} strana
   * @param {{ sirina: number, tema: string, mirno: boolean }} uvjeti
   * @param {any} popis  ulaz za `popisi`
   * @param {number} sat  početno vrijeme stranice, isto na obje strane
   * @param {Map<string, boolean>} [funkcije]  ako je zadano, ovdje se bilježi koje su funkcije skripti izvedene
   * @param {{ popis: { metoda: string, putanja: string, status: number }[], dogodilo: Set<number> }} [ocekivani]  neuspjeli odgovori koji nisu greška
   */
  static async otvori(preglednik, strana, uvjeti, popis, sat, funkcije, ocekivani = { popis: [], dogodilo: new Set() }) {
    const s = new Strana();
    s.popis = popis;
    s.chromium = preglednik.browserType().name() === "chromium";
    s.preskoci = popis.preskoci ?? [];
    s.#kontekst = await preglednik.newContext({ viewport: { width: uvjeti.sirina, height: VISINA[uvjeti.sirina] ?? 900 }, colorScheme: uvjeti.tema, reducedMotion: uvjeti.mirno ? "reduce" : "no-preference", locale: "hr-HR", timezoneId: "Europe/Zagreb", serviceWorkers: "block" });
    try {
      await s.#kontekst.addInitScript({ content: `(${uvod})();Object.assign(window.__uzor,{mete:${mete},pravila:${pravila}});` });
      await s.#kontekst.clock.install({ time: sat });
      await s.#kontekst.clock.pauseAt(sat + 1000);
      const str = (s.stranica = await s.#kontekst.newPage());
      str.setDefaultTimeout(10_000);
      str.on("pageerror", (e) => s.#konzola.push(bezAdrese(poruka(e))));
      // Samo isti poslužitelj i potpuno ista putanja, s upitom; metodu zna odgovor, a poruka preglednika samo adresu i status.
      const izvor = new URL(strana.adresa.replaceAll("{tema}", uvjeti.tema)).origin;
      const ocekivan = (adresa, status, metoda) => ocekivani.popis.findIndex((x) => adresa === izvor + x.putanja && status === x.status && (metoda === undefined || metoda === x.metoda));
      str.on("console", (m) => {
        if (m.type() !== "error") return;
        const status = /^Failed to load resource: the server responded with a status of (\d{3})\b/.exec(m.text());
        if (!status || ocekivan(m.location().url, Number(status[1])) < 0) s.#konzola.push(bezAdrese(m.text()));
      });
      str.on("websocket", (w) => { if (jeRazvojna(w.url())) s.razvojna = true; });
      str.on("request", (r) => { if (jeRazvojna(r.url())) s.razvojna = true; if (!["eventsource", "websocket", "media"].includes(r.resourceType())) s.#uTijeku.add(r); });
      for (const kraj of ["requestfinished", "requestfailed"]) str.on(kraj, (r) => s.#uTijeku.delete(r));
      str.on("requestfailed", (r) => s.#konzola.push(`nije učitano: ${bezAdrese(r.url())}`));
      str.on("response", (r) => {
        if (r.status() < 400) return;
        const i = ocekivan(r.url(), r.status(), r.request().method());
        if (i < 0) s.#konzola.push(`nije učitano (${r.status()}): ${bezAdrese(r.url())}`); else ocekivani.dogodilo.add(i);
      });
      str.on("dialog", (d) => { s.#dogadaji.push(`${d.type()}: ${d.message()}`); d.dismiss().catch(() => {}); });
      str.on("filechooser", () => s.#dogadaji.push("izbor datoteke"));
      str.on("download", (d) => { s.#dogadaji.push(`preuzimanje ${d.suggestedFilename()}`); d.cancel().catch(() => {}); });
      str.on("popup", (p) => { s.#dogadaji.push(`novi prozor ${p.url().split("/").pop()}`); p.close().catch(() => {}); });
      if (funkcije && s.chromium) { s.#funkcije = funkcije; await str.coverage.startJSCoverage({ resetOnNavigation: false }); }
      if (strana.priprema) await (await import(pathToFileURL(isAbsolute(strana.priprema) ? strana.priprema : join(REPO, strana.priprema)).href)).default(str, uvjeti);
      const cilj = strana.adresa.replaceAll("{tema}", uvjeti.tema);
      const odgovor = await str.goto(cilj, { waitUntil: "load", timeout: CEKAJ });
      if (odgovor && odgovor.status() >= 400) throw new Error(`stranica vraća HTTP ${odgovor.status()}`);
      if (strana.cekaj) await s.#cekaj(strana.cekaj, CEKAJ);
      const postaviTemu = () => str.evaluate((t) => { const e = document.documentElement; const ista = e.dataset.theme === t; e.dataset.theme = t; return ista; }, uvjeti.tema);
      await postaviTemu();
      await s.#pusti(NAKON_KORAKA);
      // Aplikacija pri pokretanju može vratiti svoju temu.
      if (!await postaviTemu()) await s.#smiri();
      await Promise.all(s.#okviri().map((f) => f.evaluate(zaboraviPrijelaze)));
      s.#pocetak = new URL(str.url());
      return s;
    } catch (e) {
      // Preglednik koji se gasi prekida otvaranje i drugim greškama (npr. ERR_ABORTED).
      await new Promise((r) => { setTimeout(r, 200); });
      const zivo = s.ziva;
      await s.zatvori().catch(() => {});
      throw zivo ? e : new Error("browser has been closed");
    }
  }

  /** Zatvorena stranica ili ugašen preglednik; tada i obične provjere (npr. položaj elementa) vraćaju pogrešan odgovor. */
  get ziva() { return !this.stranica?.isClosed() && (this.#kontekst.browser()?.isConnected() ?? true); }

  #funkcije = null;
  async zatvori() {
    if (this.#funkcije) for (const l of await this.stranica.coverage.stopJSCoverage().catch(() => [])) for (const f of l.functions) {
      if (!f.functionName) continue;
      const ime = `${l.url.split("/").pop().split("?")[0]}: ${f.functionName}`;
      this.#funkcije.set(ime, (this.#funkcije.get(ime) ?? false) || f.ranges[0].count > 0);
    }
    await this.#kontekst.close();
  }

  /** Vrijeme stranice stoji, pa se uz čekanje mora i pomicati. */
  async #cekaj(selektor, najdulje = 10_000) {
    const mjesto = this.#mjesto(selektor);
    for (const kraj = Date.now() + najdulje; ;) {
      if (await mjesto.isVisible()) return;
      if (Date.now() > kraj) throw new Error(`„${selektor}” se nije pojavio`);
      await this.stranica.clock.runFor(100);
      await new Promise((r) => { setTimeout(r, 50); });
    }
  }

  /** `okvir >>> element` traži element unutar iframea. */
  #mjesto(selektor) {
    const dijelovi = selektor.split(">>>").map((x) => x.trim());
    return dijelovi.slice(0, -1).reduce((o, d) => o.frameLocator(d), this.stranica).locator(dijelovi.at(-1)).first();
  }

  #okviri() { return this.stranica.frames().filter((f) => !f.isDetached()); }

  async #smiri() {
    let tihih = 0;
    let osvjezeno = 0;
    let odgovori = [];
    for (const kraj = Date.now() + 12_000; Date.now() < kraj;) {
      odgovori = await Promise.all(this.#okviri().map(async (f) => {
        try {
          let mis = this.#mis;
          if (mis && f.parentFrame()) { const b = await (await f.frameElement()).boundingBox(); mis = b && mis.x >= b.x && mis.y >= b.y && mis.x < b.x + b.width && mis.y < b.y + b.height ? { x: mis.x - b.x, y: mis.y - b.y } : null; }
          return await f.evaluate(smiri, mis);
        } catch (e) { if (this.stranica.isClosed()) throw e; return { mirno: false, misKasni: false }; }
      }));
      // Preglednik osvježava :hover s odgodom kad se sadržaj pod mirnim pokazivačem promijeni; isti pomak to čini odmah.
      // Iza otvorenog prozora ni to ne pomaže, jer pokazivač tada nije ni nad čim, pa se pokušava najviše dvaput.
      if (odgovori.some((o) => o.misKasni) && osvjezeno < 2) { osvjezeno++; tihih = 0; await this.stranica.mouse.move(this.#mis.x, this.#mis.y); } else if (odgovori.every((o) => o.mirno) && this.#uTijeku.size === 0) { if (++tihih >= (odgovori.length > 1 ? 2 : 1)) return; } else tihih = 0;
    }
    throw new Error("stranica se ne smiruje (animacija, mreža ili stalna promjena)");
  }

  /** Smiri, pomakni vrijeme pa opet smiri: tako se prijelazi i odgođene radnje uvijek dogode istim redom. */
  async #pusti(ms) {
    await this.#smiri();
    if (ms <= 0) return;
    await this.stranica.clock.runFor(ms);
    await this.#smiri();
  }

  /** @param {string | { broj: string }} cilj  selektor ili broj elementa iz zadnjeg popisa */
  async #element(cilj) {
    if (typeof cilj === "string") {
      await this.#cekajPostoji(cilj);
      return this.#mjesto(cilj).elementHandle();
    }
    const [f, broj] = cilj.broj.split(":").map(Number);
    const e = (await this.snimljeni[f].evaluateHandle((b) => window.__uzor.elementi[b], broj)).asElement();
    if (!e) throw new Error("element više ne postoji");
    return e;
  }

  async #cekajPostoji(selektor) {
    if (await this.#mjesto(selektor).count() === 0) throw new Error(`nema elementa „${selektor}”`);
  }

  /** `samo`: točka koja pogađa baš taj element, a ne nešto u njemu. */
  async #misNa(cilj, samo = false) {
    const e = await this.#element(cilj);
    const t = await e.evaluate(tocka, samo);
    if (!t) throw new Error("element nije vidljiv ili je prekriven");
    const b = await e.boundingBox();
    if (!b) throw new Error("element nije vidljiv");
    await this.#misDo(b.x + t.x, b.y + t.y);
    return e;
  }

  async #misDo(x, y) {
    const javi = (krece) => Promise.all(this.#okviri().map((f) => f.evaluate(pokazivac, krece).catch(() => {})));
    await javi(true);
    this.#mis = { x, y };
    await this.stranica.mouse.move(x, y);
    await this.#smiri();
    await javi(false);
  }

  /** Pritisak i otpuštanje mjere se odvojeno: brzi klik prekinuo bi prijelaz na slučajnom mjestu. */
  async #pritisni(opcije) { if (!this.#drzi) { await this.stranica.mouse.down(opcije); await this.#smiri(); } this.#drzi = false; await this.stranica.mouse.up(opcije); }
  /** Tipka miša ostala je pritisnuta nakon koraka `pritisak`; idući klik ili `otpusti` je pušta. */
  #drzi = false;

  static koraci = {
    klik: async (s, cilj) => { await s.#misNa(cilj); await s.#pritisni(); },
    dvoklik: async (s, cilj) => { await s.#misNa(cilj); await s.#pritisni({ clickCount: 1 }); await s.#pritisni({ clickCount: 2 }); },
    desni: async (s, cilj) => { await s.#misNa(cilj); await s.#pritisni({ button: "right" }); },
    mis: async (s, cilj) => { await s.#misNa(cilj); },
    pritisak: async (s, cilj) => { await s.#misNa(cilj); await s.stranica.mouse.down(); s.#drzi = true; },
    otpusti: async (s) => { await s.#pritisni(); },
    // Miš se makne prije puštanja, pa pritisak ne postane klik.
    odustani: async (s) => { await s.#misDo(0, 0); await s.#pritisni(); },
    misTocno: async (s, cilj) => { await s.#misNa(cilj, true); },
    klikTocno: async (s, cilj) => { await s.#misNa(cilj, true); await s.#pritisni(); },
    makni: async (s) => { await s.#misDo(0, 0); },
    povuci: async (s, cilj, dx, dy) => {
      await s.#misNa(cilj);
      const { x, y } = s.#mis;
      await s.stranica.mouse.down();
      for (let i = 1; i <= 4; i++) await s.#misDo(x + (dx * i) / 4, y + (dy * i) / 4);
      await s.stranica.mouse.up();
    },
    oznaci: async (s, cilj) => {
      const e = await s.#element(cilj);
      await e.evaluate((x) => { window.__uzor.pomakni.call(x, { block: "center", behavior: "instant" }); });
      const b = await e.boundingBox();
      const r = await e.evaluate((x) => { const o = document.createRange(); o.selectNodeContents(x); const [a, k] = [x.getBoundingClientRect(), o.getClientRects()[0]]; return k ? { x: k.x - a.x, y: k.y - a.y, w: k.width, h: k.height } : null; });
      if (!b || !r) throw new Error("nema teksta za označavanje");
      const y = b.y + r.y + r.h / 2;
      await s.#misDo(b.x + r.x + 1, y);
      await s.stranica.mouse.down();
      await s.#misDo(b.x + r.x + r.w * 0.5, y);
      await s.stranica.mouse.up();
    },
    fokus: async (s, cilj) => { await (await s.#element(cilj)).focus(); },
    upis: async (s, cilj, tekst) => { await (await s.#element(cilj)).fill(tekst); },
    tipkaj: async (s, tekst) => { for (const slovo of tekst) { await s.stranica.keyboard.type(slovo); await s.#smiri(); } },
    odaberi: async (s, cilj, redni) => { await (await s.#element(cilj)).selectOption({ index: redni }); },
    tipka: async (s, ime) => { await s.stranica.keyboard.press(ime); },
    kotac: async (s, cilj, dy) => { const e = await s.#element(cilj); const b = await e.boundingBox(); const v = s.stranica.viewportSize(); if (!b) throw new Error("element nije vidljiv"); await s.#misDo(Math.min(v.width - 2, Math.max(1, b.x + b.width / 2)), Math.min(v.height - 2, Math.max(1, Math.max(b.y, 0) + Math.min(b.height, v.height) / 2))); await s.stranica.mouse.wheel(0, dy); },
    velicina: async (s, sirina, visina) => { await s.stranica.setViewportSize({ width: sirina, height: visina ?? s.stranica.viewportSize().height }); },
    vrijeme: async (s, ms) => { for (let p = 0; p < ms; p += 2500) await s.#pusti(Math.min(2500, ms - p)); },
    cekaj: async (s, selektor) => { await s.#cekaj(selektor); },
    natrag: async (s) => { await s.stranica.goBack({ waitUntil: "commit" }); },
  };

  async korak([radnja, ...ulaz]) {
    if (!Object.hasOwn(Strana.koraci, radnja)) throw new Error(`nepoznat korak „${radnja}”`);
    await Strana.koraci[radnja](this, ...ulaz);
    await this.#pusti(radnja === "vrijeme" ? 0 : NAKON_KORAKA);
  }

  /** Svojstva koja stranica postavlja, a još nisu među poznatima. */
  async novaSvojstva(poznata) { return (await Promise.all(this.#okviri().map((f) => f.evaluate(postavljena, poznata)))).flat(); }

  /** Sažetak stanja nakon koraka. Brojevi elemenata su `okvir:broj`. */
  async snimi(svojstva, bezStila = false) {
    this.snimljeni = this.#okviri();
    const okviri = await Promise.all(this.snimljeni.map((f, i) => f.evaluate(popisi, { ...this.popis, svojstva, bezStila, ...(i === 0 ? {} : { korijeni: ["body"], omotaci: [] }) })));
    const [glavni] = okviri;
    const puni = (i, broj) => (broj === null ? null : `${i}:${broj}`);
    let [fokus, dubina] = [glavni.fokus && { ...glavni.fokus, broj: puni(0, glavni.fokus.broj) }, 0];
    while (fokus?.okvir) {
      const i = await this.#okvirElementa(fokus.broj, dubina);
      if (i < 0 || !okviri[i].fokus) break;
      fokus = { ...okviri[i].fokus, broj: puni(i, okviri[i].fokus.broj) };
      dubina = i;
    }
    this.#stablo = null;
    return {
      zbroj: okviri.map((o) => o.zbroj).join(), ponasanje: [...okviri.map((o) => `${o.ponasanje} ${o.pomak}`), this.mjesto()].join(),
      nadjeni: glavni.nadjeni, izvan: glavni.izvan, elemenata: okviri.reduce((z, o) => z + o.elemenata, 0), vidljivih: okviri.reduce((z, o) => z + o.vidljivih, 0), okvira: okviri.length,
      zapis: okviri.flatMap((o, i) => o.zapis.map((z) => ({ ...z, okvir: i, broj: puni(i, z.broj) }))),
      dogadaji: [...this.#dogadaji.splice(0), ...okviri.flatMap((o) => o.dogadaji)].sort(), konzola: this.#konzola.splice(0).sort(),
      fokus, oznaceno: okviri.map((o) => o.oznaceno).join(""), platno: okviri.some((o) => o.platno), pomak: glavni.pomak, mjesto: this.mjesto(),
    };
  }

  async #okvirElementa(broj, f) {
    if (broj === null) return -1;
    const e = (await this.snimljeni[f].evaluateHandle((b) => window.__uzor.elementi[b], Number(broj.split(":")[1]))).asElement();
    const okvir = await e?.contentFrame();
    return okvir ? this.snimljeni.indexOf(okvir) : -1;
  }

  #stablo = null;
  /** Puna stabla korijena; sadržaj okvira (iframe) nastavlja se ispod svojeg elementa. */
  async stabla() {
    if (this.#stablo) return this.#stablo;
    const sva = await Promise.all(this.snimljeni.map((f) => f.evaluate(stabla)));
    const oznaci = (n, i, mjesta) => { if (n.oznaka === "iframe") mjesta.push(n); n.broj = `${i}:${n.broj}`; for (const d of n.djeca) oznaci(d, i, mjesta); };
    const okviri = [];
    sva.forEach((korijeni, i) => { for (const k of korijeni) if (k) oznaci(k, i, okviri); });
    for (const o of okviri) { const i = await this.#okvirElementa(o.broj, Number(o.broj.split(":")[0])); if (i > 0 && sva[i][0]) o.djeca = [sva[i][0]]; }
    return (this.#stablo = sva[0]);
  }

  async stilovi(brojevi) {
    const izlaz = new Array(brojevi.length);
    for (const [i, f] of this.snimljeni.entries()) {
      const moji = brojevi.flatMap((b, n) => (Number(b.split(":")[0]) === i ? [[n, Number(b.split(":")[1])]] : []));
      if (moji.length > 0) (await f.evaluate(stilovi, moji.map(([, b]) => b))).forEach((s, n) => { izlaz[moji[n][0]] = s; });
    }
    return izlaz;
  }

  /** Vidi `odMisa` u popis.mjs. */
  async odMisa(z) { const [i, broj] = z.broj ? z.broj.split(":").map(Number) : [z.okvir]; return this.snimljeni[i].evaluate(odMisa, { broj, redni: z.redni, ime: z.ime }); }

  async kontrole() { return (await Promise.all(this.snimljeni.map(async (f, i) => (await f.evaluate(kontrole, this.preskoci)).map((k) => ({ ...k, broj: `${i}:${k.broj}`, kljuc: `${i}¦${k.kljuc}` }))))).flat(); }
  /** Vidi `osjetljivi` u pravila.mjs. `dodatni` su puni brojevi (`okvir:broj`). */
  async osjetljivi(dodatni = []) {
    const svi = await Promise.all(this.snimljeni.map((f, i) => f.evaluate(osjetljivi, { preskoci: this.preskoci, dodatni: dodatni.filter((b) => b.startsWith(`${i}:`)).map((b) => Number(b.split(":")[1])) })));
    return { popis: svi.flatMap((x, i) => x.popis.map((e) => ({ ...e, broj: `${i}:${e.broj}` }))), necitljivi: svi.flatMap((x) => x.necitljivi), neispitivo: svi.flatMap((x) => x.neispitivo) };
  }
  async slusaciIzvana() { return [...new Set((await Promise.all(this.snimljeni.map((f) => f.evaluate(slusaciIzvana)))).flat())]; }
  /** Vidi `pokusaji` u pravila.mjs. */
  async pokusaji(kontrole, vrste) { return (await Promise.all(this.snimljeni.map(async (f, i) => (await f.evaluate(pokusaji, { vrste, preskoci: this.preskoci, kontrole: kontrole.filter((b) => b.startsWith(`${i}:`)).map((b) => Number(b.split(":")[1])) })).map((x) => ({ ...x, broj: `${i}:${x.broj}`, kljuc: `${i}¦${x.kljuc}`, skupina: `${i}¦${x.skupina}` }))))).flat(); }
  async dirnuti() { return (await Promise.all(this.snimljeni.map(async (f, i) => (await f.evaluate(dirnuti)).map((b) => `${i}:${b}`)))).flat(); }
  async pomicni() { return (await Promise.all(this.snimljeni.map(async (f, i) => (await f.evaluate(pomicni)).map((k) => ({ ...k, broj: `${i}:${k.broj}` }))))).flat(); }

  /** Tab bez punog popisa: samo element u fokusu i njegov stil. */
  async tab(tipka = "Tab") {
    await this.stranica.keyboard.press(tipka);
    await this.#smiri();
    let [i, f] = [0, await this.snimljeni[0].evaluate(fokusirani)];
    while (f.okvir) { const n = await this.#okvirElementa(f.broj === null ? null : `${i}:${f.broj}`, i); if (n < 0) break; i = n; f = await this.snimljeni[i].evaluate(fokusirani); }
    return { ...f, broj: f.broj === null ? null : `${i}:${f.broj}` };
  }

  async animacije() {
    const svi = await Promise.all(this.#okviri().map((f) => f.evaluate(animacije)));
    return { nadjene: Object.assign({}, ...svi.map((x) => x.nadjene)), necitljivi: svi.flatMap((x) => x.necitljivi) };
  }

  async vidljiviTekst() { return (await Promise.all(this.#okviri().map((f, i) => f.evaluate(vidljiviTekst, i === 0 ? this.popis.korijeni : ["body"])))).flat(); }
  async tekstovi(selektor) { return (await Promise.all(this.#okviri().map((f) => f.evaluate(tekstovi, selektor)))).flat(); }

  /** Tekst svih skripti stranice i broj onih koje se nisu dale pročitati. */
  async skripte() {
    const popis = (await Promise.all(this.#okviri().map((f) => f.evaluate(skripte)))).flat();
    const tekstovi = await Promise.all(popis.map(async (s) => {
      if (s.tekst !== undefined) return s.tekst;
      try { return await (await this.stranica.request.get(s.adresa)).text(); } catch { return null; }
    }));
    return { izvori: tekstovi.filter((t) => t !== null), necitljivih: tekstovi.filter((t) => t === null).length };
  }

  /** Slika vidljivog dijela, bez skrivanja kursora i bez diranja stranice. */
  async slika() {
    if (!this.chromium) return (await this.stranica.screenshot({ caret: "initial" })).toString("base64");
    this.#cdp ??= await this.#kontekst.newCDPSession(this.stranica);
    return (await this.#cdp.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })).data;
  }
  #cdp = null;

  /** Promjena adrese od otvaranja: samo ono što je korak dodao, jer se početne adrese dviju strana razlikuju. */
  mjesto() {
    const [a, b] = [this.#pocetak ?? new URL(this.stranica.url()), new URL(this.stranica.url())];
    if (a.origin !== b.origin || a.pathname !== b.pathname) return `otvoreno ${b.pathname.split("/").filter(Boolean).pop() ?? "/"}${b.search}${b.hash}`;
    const upit = [...b.searchParams].filter(([k, v]) => a.searchParams.get(k) !== v).map(([k, v]) => `${k}=${v}`).concat([...a.searchParams.keys()].filter((k) => !b.searchParams.has(k)).map((k) => `bez ${k}`)).join("&");
    return [upit && `?${upit}`, a.hash === b.hash ? "" : b.hash || "bez #"].filter(Boolean).join(" ") || "ista adresa";
  }
}
