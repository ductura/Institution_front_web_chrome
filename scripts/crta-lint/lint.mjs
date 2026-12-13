// crta-lint (LINT-BEZ-LIJEVE-CRTE): kartice i citati nemaju obojenu lijevu crtu
// (border-left / border-inline-start). Crta se u editoru vratila šest puta.
// Čisti ESM bez ovisnosti: čita CSS kao tekst.
//
// Nalaz je deklaracija border-left | border-inline-start (i -color) koja je:
//   - obojena: boja nije iz popisa neutralnih (vidi NEUTRALNE), ili
//   - debela: širina je barem 2px (jedan piksel je razdjelnik, ne oznaka).
// Razdjelnik od 1px u neutralnoj boji, 0 i none su dopušteni.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const KORIJENI = ["src", "packages"];
export const PRESKOCI = new Set(["node_modules", ".next", "dist", "test-results", "playwright-report"]);
export const NEUTRALNE = [
  /^var\(--rule(-2)?\)$/,
  /^var\(--glass-rim\)$/,
  /^var\(--line(-2)?\)$/,
  /^currentcolor$/,
  /^transparent$/,
  /^inherit$/,
];
export const MIN_DEBLJINA_PX = 2;

const SVOJSTVO = /(^|[;{\s])(border-(?:left|inline-start))(-color)?\s*:\s*([^;}]*)/g;

function bezKomentara(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

/** Širina u px iz tokena; 0 ako nema broja; thin/medium/thick po CSS-u. */
export function sirinaPx(token) {
  if (token === "thin") return 1;
  if (token === "medium") return 3;
  if (token === "thick") return 5;
  const m = /^(\d*\.?\d+)(px|rem|em)?$/.exec(token);
  if (!m) return null;
  const n = parseFloat(m[1]);
  return m[2] === "rem" || m[2] === "em" ? n * 16 : n;
}

function tokeni(v) {
  const out = [];
  let d = 0, cur = "";
  for (const c of v.trim()) {
    if (c === "(") d++;
    if (c === ")") d--;
    if (/\s/.test(c) && d === 0) { if (cur) out.push(cur); cur = ""; } else cur += c;
  }
  if (cur) out.push(cur);
  return out;
}

export function jeNeutralna(boja) {
  const b = boja.trim().toLowerCase();
  return NEUTRALNE.some((r) => r.test(b));
}

/** Procjena jedne deklaracije: vraća razlog nalaza ili null. */
export function procijeni(imeLongHand, vrijednost) {
  const v = vrijednost.replace(/!important/i, "").trim();
  const t = tokeni(v);
  if (t.length === 0) return null;
  if (imeLongHand === "color") return jeNeutralna(v) ? null : "obojena";
  const stil = t.find((x) => /^(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset)$/.test(x));
  if (t.length === 1 && (t[0] === "0" || t[0] === "none" || t[0] === "initial" || t[0] === "unset" || t[0] === "inherit")) return null;
  if (stil === "none" || stil === "hidden") return null;
  let sirina = null;
  const ostalo = [];
  for (const x of t) {
    const s = sirinaPx(x);
    if (s !== null && sirina === null) sirina = s; else if (x !== stil) ostalo.push(x);
  }
  if (sirina === 0) return null;
  if (sirina === null && stil) sirina = 3; // izostavljena širina u zbijenom zapisu = medium
  const boja = ostalo.join(" ");
  if (boja && !jeNeutralna(boja)) return "obojena";
  if (sirina !== null && sirina >= MIN_DEBLJINA_PX) return "debela";
  return null;
}

function selektorPrije(src, poz) {
  const o = src.lastIndexOf("{", poz);
  if (o < 0) return "";
  const k = Math.max(src.lastIndexOf("}", o), src.lastIndexOf(";", o), src.lastIndexOf("{", o - 1));
  return src.slice(k + 1, o).replace(/\s+/g, " ").trim();
}

/** Svi nalazi jednog CSS izvora: [{ line, svojstvo, vrijednost, razlog, selektor }]. */
export function lintCss(src) {
  const cist = bezKomentara(src);
  const out = [];
  SVOJSTVO.lastIndex = 0;
  let m;
  while ((m = SVOJSTVO.exec(cist))) {
    const [, pre, ime, sufiks, vr] = m;
    const poz = m.index + pre.length;
    const razlog = procijeni(sufiks ? "color" : "short", vr);
    if (!razlog) continue;
    out.push({
      line: cist.slice(0, poz).split("\n").length,
      svojstvo: ime + (sufiks ?? ""),
      vrijednost: vr.trim(),
      razlog,
      selektor: selektorPrije(cist, poz),
    });
  }
  return out;
}

export function nadiCss(korijen) {
  const out = [];
  function hodaj(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (PRESKOCI.has(e.name)) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) hodaj(p);
      else if (e.name.endsWith(".css")) out.push(p);
    }
  }
  for (const k of KORIJENI) { try { hodaj(join(korijen, k)); } catch { /* nema mape */ } }
  return out.sort();
}

export function lintRepo(korijen) {
  const nalazi = [];
  for (const p of nadiCss(korijen)) {
    const datoteka = relative(korijen, p).split(sep).join("/");
    for (const n of lintCss(readFileSync(p, "utf8"))) nalazi.push({ datoteka, ...n });
  }
  return nalazi;
}

/**
 * Iznimke: [{ datoteka, broj, razlog, vrsta }]. Datoteka smije imati najviše `broj`
 * nalaza; svaki iznad toga je NOVI nalaz. Praznu ili krivu iznimku (bez razloga) odbija.
 */
export function noviNalazi(nalazi, iznimke) {
  const dopusteno = new Map(iznimke.map((i) => [i.datoteka, i.broj]));
  const viden = new Map();
  const novi = [];
  for (const n of nalazi) {
    const k = (viden.get(n.datoteka) ?? 0) + 1;
    viden.set(n.datoteka, k);
    if (k > (dopusteno.get(n.datoteka) ?? 0)) novi.push(n);
  }
  return novi;
}

export function provjeriIznimke(iznimke) {
  const greske = [];
  const vidjene = new Set();
  for (const i of iznimke) {
    if (!i.datoteka || !Number.isInteger(i.broj) || i.broj < 1) greske.push(`neispravna iznimka: ${JSON.stringify(i)}`);
    if (!i.razlog || i.razlog.trim().length < 10) greske.push(`iznimka bez razloga: ${i.datoteka}`);
    if (!["editor-STUD-4", "nije-kartica"].includes(i.vrsta)) greske.push(`nepoznata vrsta iznimke (${i.vrsta}): ${i.datoteka}`);
    if (vidjene.has(i.datoteka)) greske.push(`datoteka dvaput u iznimkama: ${i.datoteka}`);
    vidjene.add(i.datoteka);
  }
  return greske;
}

/** Iznimke koje su postale suvišne (nalaza je sada manje nego dopušteno). */
export function zastarjeleIznimke(nalazi, iznimke) {
  const broj = new Map();
  for (const n of nalazi) broj.set(n.datoteka, (broj.get(n.datoteka) ?? 0) + 1);
  return iznimke.filter((i) => (broj.get(i.datoteka) ?? 0) < i.broj);
}

export function redak(n) {
  return `${n.datoteka}:${n.line}  ${n.svojstvo}: ${n.vrijednost}  (${n.razlog}; ${n.selektor || "?"})`;
}
