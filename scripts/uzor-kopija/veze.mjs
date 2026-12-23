// Što stranica prototipa učitava: iz oznaka, stilova i skripti. Služi za dvije stvari: početni popis
// datoteka i provjeru da kopija nije ostala bez nečega što joj treba.
import { posix } from "node:path";

import { blokovi, zamijeniBlokove } from "./html.mjs";

const NASTAVCI = String.raw`(?:svg|png|jpe?g|webp|gif|ico|pdf|m?js|css|json|woff2?|ttf|otf|mp[34]|webm|wasm)`;
const LICENCA = /(?:licen[cs]e|^ofl|copying|notice)[^/]*(?:\.txt|\.md)?$/i;
const vanjska = (u) => /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|$)/i.test(u);
const cista = (u) => u.replace(/&amp;/g, "&").split(/[?#]/)[0];

function izCssa(css) {
  const bez = css.replace(/\/\*[\s\S]*?\*\//g, "");
  return [...bez.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)|@import\s+["']([^"']+)["']/g)].map((m) => (m[2] ?? m[3]).trim());
}

function izHtmla(html) {
  const datoteke = [], stranice = [], stilovi = [], skripte = [];
  for (const b of blokovi(html)) {
    if (b.vrsta === "style") stilovi.push(b.tijelo);
    else if (b.vrsta === "script" && !/\bsrc\s*=/i.test(b.atributi)) skripte.push(b.tijelo);
  }
  const samoOznake = zamijeniBlokove(html, (b) => (b.vrsta === "komentar" ? "" : b.glava));
  for (const m of samoOznake.matchAll(/<([a-z]+)\b([^>]*)>/gi)) {
    for (const a of m[2].matchAll(/\b(src|href|poster|data)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
      const adresa = (a[2] ?? a[3] ?? a[4]).trim();
      if (m[1].toLowerCase() === "iframe") stranice.push(adresa);
      else if (m[1].toLowerCase() !== "a" || !/\.html?$/i.test(cista(adresa))) datoteke.push(adresa);
    }
    for (const a of m[2].matchAll(/\bsrcset\s*=\s*"([^"]*)"/gi)) datoteke.push(...a[1].split(",").map((x) => x.trim().split(/\s+/)[0]));
  }
  return { datoteke, stranice, stilovi, skripte };
}

/** Nizovi u skripti koji izgledaju kao putanja; `sigurna` je ona s ./ ili ../ ili iz import(). */
function izSkripte(js) {
  const nadjene = [];
  for (const m of js.matchAll(new RegExp(String.raw`(import\(\s*)?["'\x60=(]((?:\.{1,2}\/)*[\w@./-]*[\w-]\.${NASTAVCI})(?=["'\x60?#)\s&])`, "g"))) {
    nadjene.push({ adresa: m[2], sigurna: Boolean(m[1]) || m[2].startsWith("."), modul: Boolean(m[1]) });
  }
  for (const m of js.matchAll(/["'`]((?:\.{1,2}\/)*[\w-][\w./-]*\/)["'`]/g)) nadjene.push({ adresa: m[1], mapa: true });
  return nadjene;
}

/**
 * Obiđe sve što stranice učitavaju.
 * @param {string[]} stranice putanje HTML datoteka
 * @param {{ ima: (p: string) => boolean, tekst: (p: string) => string, sve: string[] }} izvor
 * @returns veze (tko učitava što), stranice u <iframe>, datoteke koje se koriste, tražene koje ne postoje (`nema`) i apsolutne adrese (`apsolutne`)
 */
export function obidiVeze(stranice, { ima, tekst, sve }) {
  const veze = [], okviri = new Set(), koristi = new Set(), nema = new Map(), apsolutne = new Set(), obidjeno = new Set();
  const dodaj = (adresa, mapa, tko, obavezna = true) => {
    if (vanjska(adresa)) return null;
    if (adresa.startsWith("/")) { apsolutne.add(`${tko}: ${adresa}`); return null; }
    const p = posix.normalize(posix.join(mapa, decodeURI(cista(adresa))));
    if (ima(p)) { koristi.add(p); veze.push({ iz: tko, u: p }); return p; }
    if (obavezna && !nema.has(p)) nema.set(p, tko);
    return null;
  };
  const stil = (css, mapa, tko) => {
    for (const adresa of izCssa(css)) {
      const p = dodaj(adresa, mapa, tko);
      if (p?.endsWith(".css")) datoteka(p, mapa);
    }
  };
  const skripta = (js, mapa, mapaStranice, tko, tkoStranica) => {
    for (const { adresa, sigurna, modul, mapa: jeMapa } of izSkripte(js)) {
      if (vanjska(adresa) || adresa.startsWith("/")) continue;
      // Adresa u DOM-u ovisi o stranici, import() i currentScript o skripti.
      const mogucnosti = [...new Set(modul ? [mapa] : [mapaStranice, mapa])].map((m) => posix.normalize(posix.join(m, adresa)));
      if (jeMapa) {
        for (const m of mogucnosti) if (m !== "./" && !m.startsWith("..") && m !== `${mapaStranice}/` && m !== `${mapa}/`) for (const p of sve) if (p.startsWith(m)) koristi.add(p);
        continue;
      }
      const p = mogucnosti.find(ima);
      if (p) { koristi.add(p); veze.push({ iz: p === posix.normalize(posix.join(mapaStranice, adresa)) ? tkoStranica : tko, u: p }); datoteka(p, mapaStranice, tkoStranica); }
      else if (sigurna && !nema.has(mogucnosti[0])) nema.set(mogucnosti[0], tko);
    }
  };
  function datoteka(p, mapaStranice, tkoStranica) {
    const kljuc = `${p}\0${mapaStranice}`;
    if (obidjeno.has(kljuc)) return;
    obidjeno.add(kljuc);
    if (p.endsWith(".css")) stil(tekst(p), posix.dirname(p), p);
    if (/\.m?js$/.test(p)) skripta(tekst(p), posix.dirname(p), mapaStranice, p, tkoStranica);
  }
  function stranica(p) {
    if (obidjeno.has(p)) return;
    obidjeno.add(p);
    koristi.add(p);
    const mapa = posix.dirname(p);
    const u = izHtmla(tekst(p));
    for (const adresa of u.datoteke) { const d = dodaj(adresa, mapa, p); if (d) datoteka(d, mapa, p); }
    for (const css of u.stilovi) stil(css, mapa, p);
    for (const js of u.skripte) skripta(js, mapa, mapa, p, p);
    for (const adresa of u.stranice) { const d = dodaj(adresa, mapa, p); if (d) { okviri.add(d); stranica(d); } }
  }
  for (const p of stranice) {
    if (!ima(p)) throw new Error(`nema stranice ${p}`);
    stranica(p);
  }
  // Licenca putuje s datotekama uz koje stoji.
  const mape = new Set([...koristi].map((p) => posix.dirname(p)));
  for (const p of sve) if (LICENCA.test(posix.basename(p)) && mape.has(posix.dirname(p))) koristi.add(p);
  return { veze, okviri: [...okviri], koristi: [...koristi].sort(), nema: [...nema].map(([putanja, tko]) => ({ putanja, tko })), apsolutne: [...apsolutne] };
}
