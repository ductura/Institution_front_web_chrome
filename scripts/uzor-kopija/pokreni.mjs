// Radi li kopija: ista stranica iz izvornika i iz kopije, isti klikovi, usporedba grešaka, datoteka i DOM-a.
// Izgled (stilovi, položaj, animacije) uspoređuje scripts/css-uzora/usporedi; ovdje je samo ponašanje.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, posix, resolve, sep } from "node:path";

import { MAPA, procitajOpis, slozi } from "./kopija.mjs";

const VRSTE = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".json": "application/json",
  ".woff2": "font/woff2", ".woff": "font/woff", ".pdf": "application/pdf", ".txt": "text/plain; charset=utf-8",
};
const SIRINE = [1440, 400];
// Ono što aplikacija daje oko zaslona: bez razmaka preglednika i s punom visinom. Ostalo je na kopiji.
const OSNOVA = "/__uzor/osnova.css";
const NAJVISE_KLIKOVA = 300;

/** Statički poslužitelj jedne mape; `umjesto` daje sadržaj pojedinih adresa, `zaglavlja` se čitaju kod svakog zahtjeva. */
export async function posluzi(mapa, { umjesto = new Map(), zaglavlja = () => ({}) } = {}) {
  const korijen = resolve(mapa);
  const posluzitelj = createServer((zahtjev, odgovor) => {
    const adresa = decodeURIComponent(new URL(zahtjev.url, "http://x").pathname);
    const putanja = resolve(join(korijen, adresa));
    if (adresa === "/favicon.ico") { odgovor.writeHead(204).end(); return; }
    const tijelo = umjesto.get(adresa) ?? (putanja.startsWith(korijen + sep) && existsSync(putanja) && statSync(putanja).isFile() ? readFileSync(putanja) : null);
    if (tijelo === null) { odgovor.writeHead(404).end(); return; }
    odgovor.writeHead(200, { "Content-Type": VRSTE[extname(adresa).toLowerCase()] ?? "application/octet-stream", "Cache-Control": "no-store", ...zaglavlja() }).end(tijelo);
  });
  await new Promise((r) => posluzitelj.listen(0, "127.0.0.1", r));
  return { adresa: `http://127.0.0.1:${posluzitelj.address().port}`, zatvori: () => new Promise((r) => { posluzitelj.closeAllConnections(); posluzitelj.close(r); }) };
}

const uAtribut = (selektor) => (selektor.startsWith(".") ? { klasa: selektor.slice(1) } : { atribut: selektor.slice(1, -1) });

/** Cijela stranica za kopiju koja u aplikaciju ide kao <body>: isti dokument, a tijelo u elementima ograde. */
export function stranicaUOgradi(html, { korijen, tijelo }) {
  const oznaka = (selektor, dodatne = "", ostalo = "") => {
    const { klasa, atribut } = uAtribut(selektor);
    const klase = [klasa, dodatne].filter(Boolean).join(" ");
    return `<div data-uzor-ograda=""${klase ? ` class="${klase}"` : ""}${atribut ? ` ${atribut}` : ""}${ostalo}>`;
  };
  // Atributi s <html> (npr. početna tema) prelaze na korijen, kao i u stilu.
  const naHtmlu = (/<html\b([^>]*)>/i.exec(html)?.[1] ?? "").replace(/\s*\blang\s*=\s*(?:"[^"]*"|\S+)/i, "");
  const klaseHtmla = /\bclass\s*=\s*"([^"]*)"/i.exec(naHtmlu)?.[1] ?? "", ostaloHtmla = naHtmlu.replace(/\s*\bclass\s*=\s*"[^"]*"/i, "");
  return html.replace(/<head\b[^>]*>/i, (g) => `${g}<link rel="stylesheet" href="${OSNOVA}">`).replace(/<body\b([^>]*)>([\s\S]*)<\/body\s*>/i, (_, atributi, sadrzaj) => {
    const klase = /\bclass\s*=\s*"([^"]*)"/i.exec(atributi)?.[1] ?? "";
    const ostalo = atributi.replace(/\s*\bclass\s*=\s*"[^"]*"/i, "");
    return tijelo && tijelo !== korijen
      ? `<body>${oznaka(korijen, klaseHtmla, ostaloHtmla)}${oznaka(tijelo, klase, ostalo)}${sadrzaj}</div></div></body>`
      : `<body>${oznaka(korijen, [klaseHtmla, klase].filter(Boolean).join(" "), ostaloHtmla + ostalo)}${sadrzaj}</div></body>`;
  });
}

/** Politika stranice aplikacije; „strict-dynamic” i zabrana okvira ne vrijede za statičnu probu. */
async function politika(dopusta) {
  const { newNonce, pageContentSecurityPolicy } = await import(new URL("../../src/lib/security/content-security-policy.ts", import.meta.url));
  return pageContentSecurityPolicy({ nonce: newNonce(), development: false, issuerOrigin: null })
    .replace(" 'strict-dynamic'", "").replace("frame-ancestors 'none'", "frame-ancestors 'self'")
    .replace(/(style-src [^;]*)/, dopusta.includes("style") ? "$1 'unsafe-inline'" : "$1")
    .replace(/((?:img|font)-src [^;]*)/g, dopusta.includes("data") ? "$1 data:" : "$1");
}

/** Izvodi se u stranici: potpis DOM-a bez skripti, stilova i elemenata ograde. */
function potpisStranice() {
  const redci = [];
  const hodaj = (e, dubina) => {
    if (["SCRIPT", "STYLE", "LINK", "NOSCRIPT"].includes(e.tagName)) return;
    const ograda = e.hasAttribute("data-uzor-ograda");
    if (!ograda) {
      const atributi = [...e.attributes].map((a) => `${a.name}="${a.value.replace(/blob:\S+/g, "blob:")}"`).sort().join(" ");
      const tekst = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data.replace(/\s+/g, " ").trim()).join("|");
      redci.push(`${" ".repeat(dubina)}<${e.tagName.toLowerCase()} ${atributi}> ${tekst}`);
    }
    for (const d of e.children) hodaj(d, ograda ? dubina : dubina + 1);
    if (e.tagName === "IFRAME") for (const d of e.contentDocument?.body?.children ?? []) hodaj(d, dubina + 1);
  };
  for (const e of document.body.children) hodaj(e, 0);
  return redci;
}

/** Izvodi se u stranici: klikni i-ti vidljivi gumb; vraća njegov natpis ili null kad ga nema. */
function klikni(i) {
  const svi = (d) => [...d.querySelectorAll("button, summary, [role=tab], input[type=checkbox], input[type=radio], iframe")]
    .flatMap((e) => (e.tagName === "IFRAME" ? (e.getClientRects().length > 0 && e.contentDocument ? svi(e.contentDocument) : []) : [e]));
  const gumbi = svi(document).filter((e) => !e.disabled && e.getClientRects().length > 0);
  if (i >= gumbi.length) return null;
  const e = gumbi[i];
  const natpis = (e.getAttribute("aria-label") || e.textContent || e.id || e.tagName).replace(/\s+/g, " ").trim().slice(0, 50);
  e.click();
  return natpis;
}

/** data: iz uzora i datoteka izdvojena iz njega (izdvoji.mjs) isti su sadržaj. */
const bezIzdvajanja = (redak) => redak
  .replace(/data:[\w.+/-]+;base64,([A-Za-z0-9+/=]+)/g, (_, b) => `izdvojeno:${createHash("sha256").update(Buffer.from(b, "base64")).digest("hex").slice(0, 8)}`)
  .replace(/[\w.-]+\.([0-9a-f]{8})\.(?:svg|png|jpg|webp|gif|woff2?)/g, "izdvojeno:$1");

const prvaRazlika = (a, b) => {
  const i = a.findIndex((x, j) => x !== b[j]);
  const j = i < 0 ? a.length : i;
  return `uzor: ${(a[j] ?? "(nema)").trim().slice(0, 160)}\n    kopija: ${(b[j] ?? "(nema)").trim().slice(0, 160)}`;
};

async function otvori(preglednik, adresa, sirina) {
  const kontekst = await preglednik.newContext({ viewport: { width: sirina, height: 900 }, serviceWorkers: "block", colorScheme: "light" });
  const stranica = await kontekst.newPage();
  const greske = [], csp = new Map();
  const bez = (t) => t.replaceAll(/http:\/\/127\.0\.0\.1:\d+/g, "").replace(/blob:\S+/g, "blob:");
  await stranica.clock.setFixedTime(new Date("2026-12-22T10:00:00Z"));
  await stranica.exposeFunction("__uzorCsp", (x) => csp.set(x, (csp.get(x) ?? 0) + 1));
  await kontekst.addInitScript(() => {
    let s = 1;
    Math.random = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
    // Slučajne oznake moraju biti iste u uzoru i kopiji.
    crypto.getRandomValues = (niz) => { for (let i = 0; i < niz.length; i += 1) niz[i] = Math.floor(Math.random() * 256); return niz; };
    let br = 0;
    crypto.randomUUID = () => `00000000-0000-4000-8000-${String(br += 1).padStart(12, "0")}`;
    window.print = () => {};
    window.open = () => null;
    document.addEventListener("securitypolicyviolation", (e) => window.__uzorCsp?.(`${e.effectiveDirective} ${e.blockedURI.replace(/^(data|blob).*/, "$1")}`));
  });
  stranica.on("console", (m) => { if (m.type() === "error" && !/Content Security Policy/.test(m.text())) greske.push(`konzola: ${bez(m.text())} ${posix.basename(m.location().url ?? "")}`); });
  stranica.on("pageerror", (e) => greske.push(`iznimka: ${bez(e.message)}`));
  stranica.on("response", (r) => { if (r.status() >= 400) greske.push(`nema datoteke: ${posix.basename(new URL(r.url()).pathname)}`); });
  stranica.on("dialog", (d) => d.dismiss());
  await stranica.goto(adresa, { waitUntil: "networkidle" });
  return { stranica, greske, csp, zatvori: () => kontekst.close() };
}

/** Čeka da obje stranice budu iste (mjerači i animacije), najviše oko dvije sekunde. */
async function usporedi(a, b) {
  for (let i = 0; ; i += 1) {
    const [x, y] = (await Promise.all([a, b].map((s) => s.stranica.evaluate(potpisStranice)))).map((redci) => redci.map(bezIzdvajanja));
    const isto = x.length === y.length && x.every((r, j) => r === y[j]);
    if (isto || i >= 20) return { isto, x, y };
    await a.stranica.waitForTimeout(100);
  }
}

/** Jednaka slika je jak dokaz; razlika ovdje je samo naznaka, a uzrok nalazi usporedba izgleda. */
async function istaSlika(a, b, snimka) {
  const slika = (x) => x.stranica.screenshot({ animations: "disabled", caret: "hide" });
  for (let i = 0; i < 3; i += 1) {
    const [x, y] = [await slika(a), await slika(b)];
    if (x.equals(y)) return true;
    if (i === 2 && snimka) { writeFileSync(`${snimka}-uzor.png`, x); writeFileSync(`${snimka}-kopija.png`, y); }
    await a.stranica.waitForTimeout(300);
  }
  return false;
}

async function par(preglednik, uzor, kopija, sirina, snimka) {
  const [a, b] = [await otvori(preglednik, uzor, sirina), await otvori(preglednik, kopija, sirina)];
  let klikova = 0, razlika = null, elemenata = 0, sveKliknuto = false;
  const slike = {};
  try {
    const pocetno = await usporedi(a, b);
    elemenata = pocetno.x.length;
    slike.pocetak = await istaSlika(a, b, snimka && `${snimka}-pocetak`);
    if (!pocetno.isto) razlika = `nakon učitavanja\n    ${prvaRazlika(pocetno.x, pocetno.y)}`;
    for (let i = 0; !razlika && i < NAJVISE_KLIKOVA; i += 1) {
      const [x, y] = [await a.stranica.evaluate(klikni, i), await b.stranica.evaluate(klikni, i)];
      if (x === null && y === null) { sveKliknuto = true; break; }
      if (x !== y) { razlika = `klik ${i + 1}: uzor „${x}”, kopija „${y}”`; break; }
      klikova += 1;
      const r = await usporedi(a, b);
      if (!r.isto) razlika = `nakon klika ${klikova} („${x}”)\n    ${prvaRazlika(r.x, r.y)}`;
    }
    slike.kraj = await istaSlika(a, b, snimka && `${snimka}-kraj`);
    const vec = [...a.greske];
    const nove = b.greske.filter((g) => { const i = vec.indexOf(g); if (i >= 0) vec.splice(i, 1); return i < 0; });
    return { sirina, elemenata, klikova, sveKliknuto, slike, razlika, uUzoru: a.greske, nove: [...new Set(nove)], csp: b.csp };
  } finally {
    await a.zatvori();
    await b.zatvori();
  }
}

/** Pokreni sve stranice zaslona: jednom bez politike sadržaja, jednom s politikom aplikacije. U `snimke` idu slike koje se razlikuju. */
export async function pokreni(korijen, zaslon, snimke) {
  if (snimke) mkdirSync(snimke, { recursive: true });
  const { opis } = procitajOpis(korijen, zaslon);
  const s = slozi(korijen, zaslon);
  if (s.greske.length > 0) throw new Error(`kopija nije složena:\n${s.greske.join("\n")}`);
  const po = new Map(s.izvornici.map((x) => [x.rel, x])), izlaz = new Map(s.izlazi.map((x) => [x.rel, x]));
  const stranice = s.stranice.filter((p) => izlaz.has(p));
  for (const p of Object.keys(opis.bezKontrola ?? {})) if (!stranice.includes(p)) throw new Error(`bezKontrola: „${p}” nije stranica ovog zaslona`);
  if (stranice.length === 0) throw new Error("nijedna stranica nema odredište, pa se kopija ne može otvoriti");
  const umjesto = new Map(stranice.filter((p) => po.get(p).d.samoTijelo).map((p) => [`/${izlaz.get(p).u}`, Buffer.from(stranicaUOgradi(s.tekst(po.get(p)), opis.css))]));
  umjesto.set(OSNOVA, Buffer.from("html,body{height:100%;margin:0}\n"));
  const csp = await politika(opis.csp?.dopusta ?? []);
  let zaglavlja = {};
  const { chromium } = await import("@playwright/test");
  // Prije poslužitelja: ako se preglednik ne otvori, ništa ne ostaje otvoreno i naredba završi.
  const preglednik = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const uzor = await posluzi(join(korijen, MAPA, zaslon, "izvornik")), kopija = await posluzi(korijen, { umjesto, zaglavlja: () => zaglavlja });
  try {
    const ishodi = [];
    for (const p of stranice) for (const uzCsp of [false, true]) for (const sirina of SIRINE) {
      zaglavlja = uzCsp ? { "Content-Security-Policy": csp } : {};
      ishodi.push({ stranica: p, uzCsp, bezKontrola: opis.bezKontrola?.[p], ...await par(preglednik, `${uzor.adresa}/${p}`, `${kopija.adresa}/${izlaz.get(p).u}`, sirina, snimke && join(snimke, `${p.replace(/\W+/g, "-")}-${sirina}${uzCsp ? "-csp" : ""}`)) });
    }
    return ishodi;
  } finally {
    await preglednik.close();
    await uzor.zatvori();
    await kopija.zatvori();
  }
}

/** Što nije izmjereno. Dvije jednako prazne stranice ili nijedan klik nisu dokaz da kopija radi. */
export const neizmjereno = (i) => [
  i.elemenata === 0 && "stranica je prazna i u uzoru i u kopiji",
  i.elemenata > 0 && i.klikova === 0 && !i.razlika && !i.bezKontrola && "nijedan klik; ako stranica nema kontrola, u opis upiši bezKontrola za nju, s razlogom",
  i.klikova > 0 && i.bezKontrola && "bezKontrola je suvišan, stranica ima što kliknuti; makni ga",
  !i.razlika && !i.sveKliknuto && `klikanje je stalo na ${i.klikova}. kontroli, ostale nisu ispitane`,
].filter(Boolean);
export const uRedu = (i) => !i.razlika && i.nove.length === 0 && i.csp.size === 0 && neizmjereno(i).length === 0;

export function redakIshoda(i) {
  const r = [`${i.stranica} ${i.sirina} px${i.uzCsp ? ", CSP aplikacije" : ""}: ${uRedu(i) ? "u redu" : "NIJE U REDU"} (${i.elemenata} elemenata, ${i.klikova} klikova, grešaka u uzoru ${i.uUzoru.length}, novih ${i.nove.length}; slika na početku ${i.slike.pocetak ? "jednaka" : "različita"}, na kraju ${i.slike.kraj ? "jednaka" : "različita"})`];
  if (i.razlika) r.push(`  DOM: ${i.razlika}`);
  for (const n of neizmjereno(i)) r.push(`  nije izmjereno: ${n}`);
  for (const g of i.nove) r.push(`  novo: ${g}`);
  for (const [sto, broj] of i.csp) r.push(`  CSP blokira ${sto} ×${broj}`);
  return r.join("\n");
}
