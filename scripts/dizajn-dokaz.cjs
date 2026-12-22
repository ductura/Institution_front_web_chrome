#!/usr/bin/env node
// WEB-DIZAJN-DOKAZ: obvezni dokaz uz SPREMAN za izmjenu sučelja (Design Studio, 13. 12.).
// Snima zadane ekrane na 1440, 1250, 1050 i 400 px u oba okvira ljuske ("side" i "none",
// kako ih registrira packages/app/src/host/ljuska-po-ekranu.ts), pokreće axe (WCAG A i AA)
// i ispisuje sažetak u jednom retku. Čisti Node, bez ljuske: radi i iz PowerShella.
//
//   node scripts/dizajn-dokaz.cjs [--url http://127.0.0.1:5173] [--izlaz mapa]
//        [--ekrani /prijava,/student/moji-zadaci] [--teme dark,light] [--mobilni sirina|dodir]
//
// Aplikacija mora već raditi (`pnpm dev`); API se oponaša u pregledniku (ogledni podaci,
// nijedan zahtjev ne ide na stvarni poslužitelj). Izlaz 0 = nema critical/serious axe nalaza,
// 1 = ima ih ili snimka nije uspjela, 2 = pogrešna upotreba.
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const SIRINE = [1440, 1250, 1050, 400];
const PODRAZUMIJEVANO = ["/student/moji-zadaci", "/prijava"]; // jedan ekran po okviru (side, none)
const WCAG = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const BLOKIRA = ["critical", "serious"];
const TEME = ["dark", "light"];
const MOBILNI = ["sirina", "dodir"];
const ULOGA_PO_PUTU = (p) => (p.startsWith("/nastavnik") ? "teacher" : p.startsWith("/student") ? "student"
  : p.startsWith("/ustanova") ? "institution_admin" : /^\/operater\/(alati|postavke|upute)/.test(p) ? "network_engineer"
    : p.startsWith("/operater") ? "operator" : null);

/** Parsira argumente; vraća {opcije} ili {greska}. */
function parsirajArgumente(argv) {
  const o = { url: "http://127.0.0.1:5173", izlaz: path.join("test-results", "dizajn-dokaz"), ekrani: PODRAZUMIJEVANO, teme: ["dark"], mobilni: "sirina" };
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i];
    const v = argv[i + 1];
    if (!["--url", "--izlaz", "--ekrani", "--teme", "--mobilni"].includes(k) || v === undefined || v.startsWith("--")) return { greska: `nepoznat ili nepotpun argument: ${k}` };
    if (k === "--url") o.url = v.replace(/\/+$/, "");
    if (k === "--izlaz") o.izlaz = v;
    if (k === "--ekrani") o.ekrani = v.split(",").map((s) => s.trim()).filter(Boolean);
    if (k === "--teme") o.teme = v.split(",").map((s) => s.trim()).filter(Boolean);
    if (k === "--mobilni") o.mobilni = v;
  }
  if (o.ekrani.length === 0 || o.ekrani.some((e) => !e.startsWith("/"))) return { greska: "--ekrani: putovi moraju počinjati s /" };
  if (o.teme.length === 0 || o.teme.some((t) => !TEME.includes(t))) return { greska: "--teme: dark ili light" };
  if (!MOBILNI.includes(o.mobilni)) return { greska: "--mobilni: sirina ili dodir" };
  return { opcije: o };
}

/** Opt-in mobile evidence uses touch emulation and DPR 2, not just a narrower desktop window. */
function prikaziZaSnimanje(mobilni) {
  const sirine = mobilni === "dodir" ? [...SIRINE, 320] : SIRINE;
  return sirine.map((sirina) => {
    const dodir = mobilni === "dodir" && sirina <= 400;
    return {
      sirina,
      oznaka: dodir ? "-dodir" : "",
      context: {
        viewport: { width: sirina, height: dodir ? (sirina === 400 ? 844 : 740) : 900 },
        ...(dodir ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}),
      },
    };
  });
}

/** Okvir ("side" | "none" | "?") ekrana iz izvora ljuska-po-ekranu.ts; putovi s [param] vrijede kao uzorci. */
function okvirEkrana(izvor, put) {
  const re = /\b[sn]\("([^"]+)",\s*"[^"]*",\s*"(side|none)"/g;
  for (let m = re.exec(izvor); m; m = re.exec(izvor)) {
    const uzorak = new RegExp(`^${m[1].replace(/[.*+?^${}()|\\]/g, "\\$&").replace(/\\\[[^\]]+\\\]|\[[^\]]+\]/g, "[^/]+")}$`);
    if (uzorak.test(put.split("?")[0])) return m[2];
  }
  return "?";
}

/** Sažetak u jednom retku. */
function sazetak({ snimke, axe, okviri, pogreske, izlaz }) {
  const stanje = axe === 0 && pogreske === 0 ? "OK" : "PAD";
  return `DIZAJN-DOKAZ ${stanje} snimke=${snimke} axe=${axe} okviri=${okviri.join("+") || "-"} pogreske=${pogreske} izlaz=${izlaz}`;
}

const ime = (s) => s.replace(/^\/+/, "").replace(/[^\w-]+/g, "_") || "pocetna";
const json = (body, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

async function pokreni(opcije) {
  const { chromium } = require("@playwright/test");
  const AxeBuilder = require("@axe-core/playwright").default;
  let izvor = "";
  try { izvor = fs.readFileSync(path.join(__dirname, "..", "packages", "app", "src", "host", "ljuska-po-ekranu.ts"), "utf8"); } catch { /* okvir ostaje "?" */ }
  let nijeNadjen = "";
  try { nijeNadjen = (/notFoundTitle:\s*"([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "..", "locales", "hr.ts"), "utf8")) || [])[1] || ""; } catch { /* provjera po HTTP statusu ostaje */ }
  fs.mkdirSync(opcije.izlaz, { recursive: true });
  // DIZAJN_DOKAZ_CHROME: putanja do već instaliranog Chromea kad se verzija Playwrighta i preglednika razilaze.
  const preglednik = await chromium.launch(process.env.DIZAJN_DOKAZ_CHROME ? { executablePath: process.env.DIZAJN_DOKAZ_CHROME } : {});
  let snimke = 0, axe = 0, pogreske = 0;
  const okviri = new Set();
  const redci = [];
  try {
    for (const ekran of opcije.ekrani) {
      const okvir = okvirEkrana(izvor, ekran);
      okviri.add(okvir);
      for (const tema of opcije.teme) {
        for (const { sirina, oznaka, context } of prikaziZaSnimanje(opcije.mobilni)) {
          const ctx = await preglednik.newContext(context);
          const stranica = await ctx.newPage();
          try {
            const uloga = ULOGA_PO_PUTU(ekran);
            await stranica.route("**/api/v1/**", (r) => r.fulfill(json({ code: "not_found" }, 404)));
            await stranica.route("**/api/v1/me", (r) => r.fulfill(uloga === null
              ? json({ code: "unauthenticated" }, 401)
              : json({ // cijelo tijelo profile.me.get: nepotpuno sesija odbija
                ...(uloga === "operator" ? { roles: [], operator: true } : { roles: [uloga] }), displayName: "Iva Ogledna", institution: { slug: "izm", displayName: "Ogledni fakultet" },
                journalScope: "a".repeat(64), sessionTag: "b".repeat(64),
              })));
            await stranica.route("**/api/v1/profile/interface-locale", (r) => r.fulfill(json({ locale: null })));
            const odgovor = await stranica.goto(`${opcije.url}/aplikacija${ekran}`);
            if (!odgovor || odgovor.status() >= 400) throw new Error(`ekran ne postoji (HTTP ${odgovor ? odgovor.status() : "-"})`);
            await stranica.waitForLoadState("networkidle");
            await stranica.locator("main").first().waitFor({ state: "visible", timeout: 15000 });
            if (nijeNadjen && (await stranica.title()).includes(nijeNadjen)) throw new Error("otvorena je stranica „ne postoji”, ne traženi ekran");
            await stranica.locator("html").evaluate((h, t) => h.setAttribute("data-theme", t), tema);
            await stranica.waitForTimeout(400);
            const datoteka = path.join(opcije.izlaz, `${ime(ekran)}-${tema}-${sirina}${oznaka}.png`);
            await stranica.screenshot({ path: datoteka, fullPage: true });
            snimke += 1;
            const nalazi = (await new AxeBuilder({ page: stranica }).withTags(WCAG).analyze()).violations.filter((v) => BLOKIRA.includes(v.impact));
            axe += nalazi.length;
            for (const v of nalazi) redci.push(`  axe ${v.impact} ${v.id} ${ekran} ${tema} ${sirina}px${oznaka} (${v.nodes.length})`);
          } catch (e) {
            pogreske += 1;
            redci.push(`  pogreška ${ekran} ${tema} ${sirina}px${oznaka}: ${String(e.message).split("\n")[0]}`);
          } finally {
            await ctx.close();
          }
        }
      }
    }
  } finally {
    await preglednik.close();
  }
  for (const r of redci) console.error(r);
  console.log(sazetak({ snimke, axe, okviri: [...okviri], pogreske, izlaz: opcije.izlaz }));
  return axe === 0 && pogreske === 0 ? 0 : 1;
}

module.exports = { ULOGA_PO_PUTU, parsirajArgumente, okvirEkrana, sazetak, prikaziZaSnimanje, SIRINE };

if (require.main === module) {
  const r = parsirajArgumente(process.argv.slice(2));
  if (r.greska) { console.error(`DIZAJN-DOKAZ upotreba: ${r.greska}`); process.exit(2); }
  pokreni(r.opcije).then((kod) => process.exit(kod), (e) => { console.error(`DIZAJN-DOKAZ PAD ${e.message}`); process.exit(1); });
}
