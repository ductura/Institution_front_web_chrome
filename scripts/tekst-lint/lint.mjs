// tekst-lint: provjera tekstova sučelja na hrvatskom (messages.hr.ts).
// Čisti ESM bez ovisnosti: čita izvor kao tekst (ne izvršava ga) i izvlači literale.
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const PLACEHOLDER = "\u0001";
export const PRAVILA = ["engleski", "ravni-navodnici", "tri-tocke", "razmaci", "rjecnik"];

const ENGLESKE_RIJECI = ["Save", "Cancel", "Loading", "Error", "Submit", "Delete", "Edit", "Close", "Back", "Next"];
const ENGLESKE_BEZ_VELIKIH = ["TODO", "Lorem"];

const ESCAPES = { n: "\n", t: "\t", r: "\r", b: "\b", f: "\f", v: "\v", 0: "\0" };

function decode(raw) {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== "\\") { out += c; continue; }
    const n = raw[++i];
    if (n === "u") {
      if (raw[i + 1] === "{") { const e = raw.indexOf("}", i); out += String.fromCodePoint(parseInt(raw.slice(i + 2, e), 16)); i = e; }
      else { out += String.fromCharCode(parseInt(raw.slice(i + 1, i + 5), 16)); i += 4; }
    } else if (n === "x") { out += String.fromCharCode(parseInt(raw.slice(i + 1, i + 3), 16)); i += 2; }
    else if (n === "\n") { /* nastavak retka */ }
    else out += n in ESCAPES ? ESCAPES[n] : n;
  }
  return out;
}

/**
 * Izvlači sve literale (znakovne i predloške) iz TypeScript izvora.
 * Vraća [{ value, line, key }]; key = literal je naziv svojstva (ne vrijednost).
 * Izrazi ${…} u predlošku zamjenjuju se znakom PLACEHOLDER, a literali unutar njih
 * se izvlače zasebno. Komentari i `import … from "…"` se preskaču.
 */
export function extractStrings(src) {
  const out = [];
  let i = 0;
  let line = 1;
  let prev = ""; // zadnji značajan znak ili riječ prije trenutne točke

  function skipLineCounting(from, to) { for (let k = from; k < to; k++) if (src[k] === "\n") line++; }

  function readQuoted(q) {
    const start = line;
    let j = i + 1;
    while (j < src.length && src[j] !== q && src[j] !== "\n") j += src[j] === "\\" ? 2 : 1;
    const raw = src.slice(i + 1, j);
    skipLineCounting(i, j);
    i = j + 1;
    return { value: decode(raw), line: start };
  }

  function readTemplate() {
    const start = line;
    let value = "";
    let raw = "";
    i++;
    while (i < src.length && src[i] !== "`") {
      if (src[i] === "\\") { raw += src[i] + src[i + 1]; if (src[i + 1] === "\n") line++; i += 2; continue; }
      if (src[i] === "$" && src[i + 1] === "{") {
        value += decode(raw) + PLACEHOLDER; raw = "";
        i += 2;
        scan("}");
        i++;
        continue;
      }
      if (src[i] === "\n") line++;
      raw += src[i++];
    }
    i++;
    value += decode(raw);
    return { value, line: start };
  }

  // Skenira kod do završne zagrade `endBrace` (na istoj dubini) ili do kraja izvora.
  function scan(endBrace) {
    let depth = 0;
    while (i < src.length) {
      const c = src[i];
      if (c === "\n") { line++; i++; continue; }
      if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (c === "/" && src[i + 1] === "*") {
        const e = src.indexOf("*/", i + 2);
        const end = e < 0 ? src.length : e + 2;
        skipLineCounting(i, end); i = end; continue;
      }
      if (c === '"' || c === "'" || c === "`") {
        const afterImport = prev === "from" || prev === "import";
        const s = c === "`" ? readTemplate() : readQuoted(c);
        let k = i;
        while (k < src.length && /\s/.test(src[k])) k++;
        const key = src[k] === ":" && (prev === "{" || prev === ",");
        if (!afterImport) out.push({ ...s, key });
        prev = "str";
        continue;
      }
      if (c === "{") { depth++; prev = "{"; i++; continue; }
      if (c === "}") {
        if (depth === 0 && endBrace === "}") return;
        depth--; prev = "}"; i++; continue;
      }
      if (/[\p{L}_$]/u.test(c)) {
        let j = i; while (j < src.length && /[\p{L}\p{N}_$]/u.test(src[j])) j++;
        prev = src.slice(i, j); i = j; continue;
      }
      if (!/\s/.test(c)) prev = c;
      i++;
    }
  }

  scan(null);
  return out;
}

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function rjecnikRegexi(rjecnik) {
  const lista = [];
  for (const p of rjecnik?.pojmovi ?? []) {
    for (const stem of p.zabranjeno ?? []) {
      lista.push({ stem, kanonski: p.kanonski, re: new RegExp(`(?<![\\p{L}])${escRe(stem.toLowerCase())}\\p{L}*`, "u") });
    }
  }
  return lista;
}

const ENG_RE = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${ENGLESKE_RIJECI.join("|")})(?![\\p{L}\\p{N}_])`, "u");
const ENG2_RE = new RegExp(`(?<![\\p{L}\\p{N}_])(?:${ENGLESKE_BEZ_VELIKIH.join("|")})(?![\\p{L}\\p{N}_])`, "iu");

/** Pravila nad jednom vrijednošću. Vraća popis imena pravila (jedno po pravilu najviše jednom). */
export function pravilaZa(value, rjecnikRe = []) {
  const nalazi = [];
  if (ENG_RE.test(value) || ENG2_RE.test(value)) nalazi.push("engleski");
  if (value.includes('"')) nalazi.push("ravni-navodnici");
  if (value.includes("...")) nalazi.push("tri-tocke");
  if (/ {2,}/.test(value) || / [,.;:!?](?=\s|$|\u0001)/u.test(value.replace(/\.\.\./g, ""))) nalazi.push("razmaci");
  const low = value.toLowerCase();
  for (const r of rjecnikRe) {
    if (r.re.test(low)) nalazi.push(`rjecnik:${r.stem}→${r.kanonski}`);
  }
  return nalazi;
}

/** Nalazi jedne datoteke: [{ datoteka, redak, pravilo, tekst }]. */
export function lintSource(src, datoteka, rjecnik) {
  const re = rjecnikRegexi(rjecnik);
  const nalazi = [];
  for (const s of extractStrings(src)) {
    if (s.key) continue;
    const tekst = s.value.replaceAll(PLACEHOLDER, "${…}");
    for (const pravilo of pravilaZa(s.value, re)) nalazi.push({ datoteka, redak: s.line, pravilo, tekst });
  }
  return nalazi;
}

/** Sve messages.hr.ts pod packages/ i src/ (bez node_modules i skrivenih mapa), poredano. */
export function nadiDatoteke(korijen) {
  const rez = [];
  function hodaj(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name.startsWith(".")) continue;
      const p = join(dir, e.name);
      if (e.isDirectory()) hodaj(p);
      else if (e.name === "messages.hr.ts") rez.push(relative(korijen, p).split(sep).join("/"));
    }
  }
  for (const d of ["packages", "src"]) { try { hodaj(join(korijen, d)); } catch { /* nema mape */ } }
  return rez.sort();
}

export function lintRepo(korijen, rjecnik) {
  return nadiDatoteke(korijen).flatMap((f) => lintSource(readFileSync(join(korijen, f), "utf8"), f, rjecnik));
}

const kljuc = (n) => JSON.stringify([n.datoteka, n.pravilo, n.tekst]);

/** Osnovica u obliku [{datoteka, pravilo, tekst, broj}]; redak se ne pamti da pomak redaka ne stvara nove nalaze. */
export function napraviOsnovicu(nalazi) {
  const m = new Map();
  for (const n of nalazi) {
    const k = kljuc(n);
    m.set(k, { datoteka: n.datoteka, pravilo: n.pravilo, tekst: n.tekst, broj: (m.get(k)?.broj ?? 0) + 1 });
  }
  return [...m.values()].sort((a, b) => (a.datoteka + a.pravilo + a.tekst).localeCompare(b.datoteka + b.pravilo + b.tekst));
}

/** Nalazi kojih nema u osnovici (ili ih je više nego u osnovici). */
export function noviNalazi(nalazi, osnovica) {
  const preostalo = new Map(osnovica.map((o) => [kljuc(o), o.broj]));
  const novi = [];
  for (const n of nalazi) {
    const k = kljuc(n);
    const ostalo = preostalo.get(k) ?? 0;
    if (ostalo > 0) preostalo.set(k, ostalo - 1);
    else novi.push(n);
  }
  return novi;
}

export const redak = (n) => `${n.datoteka}:${n.redak} · ${n.pravilo} · ${n.tekst}`;

export function brojPoPravilu(nalazi) {
  const m = {};
  for (const n of nalazi) { const p = n.pravilo.split(":")[0]; m[p] = (m[p] ?? 0) + 1; }
  return m;
}
