// Usporedba dvaju popisanih zaslona (uzor i naš): sparivanje elemenata i sažimanje razlika na uzroke.
// Čista logika bez preglednika; popis elemenata radi popis.mjs, stranicom upravlja strana.mjs, a sve pokreće usporedi.mjs.

/** Najveće odstupanje položaja u px. U istom pregledniku isti raspored daje isti broj; ovo pokriva samo zaokruživanje. */
const ZAOKRUZIVANJE = 0.15;

/** Koliko su dva elementa slična; ispod 0 se ne sparuju. */
function slicnost(a, b) {
  const zajednicke = a.klase.filter((k) => b.klase.includes(k)).length;
  const isti = (a.id !== "" && a.id === b.id ? 4 : 0) + zajednicke * 2 + (a.tekst !== "" && a.tekst === b.tekst ? 3 : 0) + (a.ime !== "" && a.ime === b.ime ? 3 : 0);
  if (a.oznaka !== b.oznaka) return isti >= 2 ? isti - 1 : -1;
  return 1 + isti + (a.djeca.length === b.djeca.length ? 0.5 : 0);
}

/** Najbolje poravnanje dvaju popisa istim redoslijedom; element bez para ostaje sam. */
export function spari(a, b) {
  const parovi = [];
  // Isti početak i kraj sparuju se odmah: popisi s tisućama jednakih redaka inače traže veliku tablicu.
  const isti = (x, y) => x.potpis === y.potpis;
  let p = 0;
  while (p < a.length && p < b.length && isti(a[p], b[p])) { parovi.push([a[p], b[p]]); p++; }
  let ka = a.length;
  let kb = b.length;
  const kraj = [];
  while (ka > p && kb > p && isti(a[ka - 1], b[kb - 1])) kraj.unshift([a[--ka], b[--kb]]);
  const A = a.slice(p, ka);
  const B = b.slice(p, kb);
  const t = Array.from({ length: A.length + 1 }, () => new Float32Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) {
    const s = slicnost(A[i], B[j]);
    t[i][j] = Math.max(t[i + 1][j], t[i][j + 1], s < 0 ? 0 : s + t[i + 1][j + 1]);
  }
  let i = 0;
  let j = 0;
  while (i < A.length || j < B.length) {
    const s = i < A.length && j < B.length ? slicnost(A[i], B[j]) : -1;
    if (s >= 0 && Math.abs(t[i][j] - (s + t[i + 1][j + 1])) < 1e-3) parovi.push([A[i++], B[j++]]);
    else if (j >= B.length || (i < A.length && t[i + 1][j] >= t[i][j + 1])) parovi.push([A[i++], null]);
    else parovi.push([null, B[j++]]);
  }
  return [...parovi, ...kraj];
}

export const opis = (e) => `${e.oznaka}${e.id ? `#${e.id}` : ""}${e.klase.map((k) => `.${k}`).join("")}${e.tekst || e.ime ? ` „${(e.tekst || e.ime).slice(0, 40)}”` : ""}`;

/**
 * Obilazi parove i skuplja razlike u oznakama, tekstu, atributima i položaju, te parove kojima se stil razlikuje.
 * @returns {{ razlike: { vrsta: string, uzor: any, nas: any, svojstvo: string, prije: string, poslije: string }[], stilovi: { uzor: any, nas: any, roditelj: number }[], parova: number, par: Map<string, any> }}
 */
export function usporediStabla(uzor, nas) {
  const razlike = [];
  const stilovi = [];
  // Naš element za svaki element uzora, po broju iz popisa.
  const par = new Map();
  const zapisi = (vrsta, a, b, svojstvo, prije, poslije, gornji) => razlike.push({ vrsta, uzor: a, nas: b, svojstvo, prije: String(prije), poslije: String(poslije), ...(gornji ? { u: opis({ ...gornji, tekst: "", ime: "" }) } : {}) });
  /** Vraća je li u podstablu nađena razlika u položaju, da se predak ne javlja zbog djeteta. */
  const hodaj = (a, b, roditelj, gornji) => {
    par.set(a.broj, b);
    if (a.oznaka !== b.oznaka) zapisi("element", a, b, "oznaka", a.oznaka, b.oznaka);
    if (a.tekst !== b.tekst) zapisi("tekst", a, b, "tekst", a.tekst, b.tekst);
    for (const k of new Set([...Object.keys(a.atributi), ...Object.keys(b.atributi)])) if (a.atributi[k] !== b.atributi[k]) zapisi("atribut", a, b, k, a.atributi[k] ?? "(nema)", b.atributi[k] ?? "(nema)");
    if (a.pomak !== b.pomak) zapisi("pomak", a, b, "scroll x y", a.pomak, b.pomak);
    let moj = roditelj;
    if (a.sazetak !== b.sazetak) { moj = stilovi.length; stilovi.push({ uzor: a, nas: b, roditelj }); }
    let dolje = false;
    for (const [x, y] of spari(a.djeca, b.djeca)) {
      if (x && y) dolje = hodaj(x, y, moj, a) || dolje;
      else { dolje = true; if (x) zapisi("element", x, null, "nema kod nas", opis(x), ""); else zapisi("element", null, y, "nema u uzoru", "", opis(y)); }
    }
    const pomak = a.kutija.map((v, i) => Math.abs(v - b.kutija[i]));
    const drukcije = pomak.some((v) => v > ZAOKRUZIVANJE);
    // Pomak se javlja uvijek, a veličina samo na najdubljem mjestu, jer je predak veći zbog djeteta.
    if (pomak[0] > ZAOKRUZIVANJE || pomak[1] > ZAOKRUZIVANJE || (drukcije && !dolje)) zapisi("polozaj", a, b, "x y š v", a.kutija.join(" "), b.kutija.join(" "), gornji);
    return dolje || drukcije;
  };
  hodaj(uzor, nas, -1, null);
  return { razlike, stilovi, parova: par.size, par };
}

const BOJE = /color$|^(fill|stroke|text-emphasis|text-decoration|outline|column-rule|caret|border-.*)$/;

/**
 * Iz izračunatih stilova para ostavlja uzroke: naslijeđena promjena javlja se samo na pretku,
 * a boje izvedene iz `color` samo kao `color`.
 * @param {{ uzor: any, nas: any, roditelj: number, a: Record<string, string>, b: Record<string, string> }[]} parovi
 */
export function uzrociStila(parovi) {
  const razlike = [];
  const promjene = parovi.map(({ a, b }) => {
    const m = new Map();
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) m.set(k, [a[k] ?? "(nema)", b[k] ?? "(nema)"]);
    return m;
  });
  parovi.forEach((par, i) => {
    const gore = par.roditelj >= 0 ? promjene[par.roditelj] : new Map();
    for (const [k, [prije, poslije]] of promjene[i]) {
      const [, pseudo, svojstvo] = /^(::[\w-]+ )?(.*)$/.exec(k);
      const isto = (x) => x !== undefined && x[0] === prije && x[1] === poslije;
      if (isto(gore.get(svojstvo)) && (parovi[par.roditelj].naslijedi?.includes(svojstvo) ?? true)) continue;
      if (pseudo && isto(promjene[i].get(svojstvo))) continue;
      const boja = promjene[i].get(`${pseudo ?? ""}color`);
      if (svojstvo !== "color" && BOJE.test(svojstvo) && isto(boja)) continue;
      razlike.push({ vrsta: "stil", uzor: par.uzor, nas: par.nas, svojstvo: k, prije, poslije });
    }
  });
  return razlike;
}

/** Razlike u pravilima @keyframes; `kljuc` je prefiks koji imena dobivaju pri ograđivanju. */
export function usporediAnimacije(uzor, nas, kljuc) {
  const bez = (ime) => (kljuc && ime.startsWith(`${kljuc}-`) ? ime.slice(kljuc.length + 1) : ime);
  const nase = Object.fromEntries(Object.entries(nas).map(([ime, tekst]) => [bez(ime), tekst]));
  const razlike = [];
  for (const ime of new Set([...Object.keys(uzor), ...Object.keys(nase)])) if (uzor[ime] !== nase[ime]) razlike.push({ vrsta: "animacija", uzor: null, nas: null, svojstvo: `@keyframes ${ime}`, prije: uzor[ime] ?? "(nema)", poslije: nase[ime] ?? "(nema)" });
  return razlike;
}

/**
 * Animacije pokrenute u jednom koraku. Isti element na dvjema stranama prepoznaje se po paru, ne po klasi.
 * @param {Map<string, any>} par  naš element za broj elementa uzora
 */
export function usporediPokrenute(uzor, nas, par) {
  const kod = (z) => [z.pseudo, z.vrsta, z.ime, z.vrijeme, z.kadrovi].join("|");
  const naziv = (z) => [z.vrsta, z.ime, z.pseudo].filter(Boolean).join(" ");
  const ostalo = [...nas];
  const uzmi = (z, uvjet) => {
    const nasBroj = z.broj === null ? null : (par.get(z.broj)?.broj ?? undefined);
    const i = ostalo.findIndex((x) => (nasBroj === null || x.broj === null ? x.opis === z.opis : x.broj === nasBroj) && uvjet(x));
    return i < 0 ? null : ostalo.splice(i, 1)[0];
  };
  const cekaju = uzor.filter((z) => !uzmi(z, (x) => kod(x) === kod(z)));
  const razlike = [];
  const zapisi = (a, b) => razlike.push({ vrsta: "pokret", zapisi: [a, b], uzor: a, nas: b, svojstvo: naziv(a ?? b), prije: a ? `${a.vrijeme} ${a.kadrovi}`.trim() : "(ne pokreće se)", poslije: b ? `${b.vrijeme} ${b.kadrovi}`.trim() : "(ne pokreće se)" });
  for (const z of cekaju) zapisi(z, uzmi(z, (x) => naziv(x) === naziv(z)));
  for (const z of ostalo) zapisi(null, z);
  return razlike;
}

/** Imena tipki koja preglednik doista šalje; ostale riječi uz `k ===` ili `case` su podaci stranice. */
const TIPKA = /^(.|Escape|Enter|Tab|Space|Arrow(Up|Down|Left|Right)|Home|End|Page(Up|Down)|Delete|Backspace|Insert|F([1-9]|1[0-2])|Key[A-Z]|Digit\d)$/u;

/** Tipke koje skripte izrijekom spominju (e.key === "…"), da se isprobaju prečaci. */
export function precaci(izvori) {
  const nadjene = new Set();
  for (const t of izvori) for (const m of t.matchAll(/\b(?:key|k|code)(?:\.toLowerCase\(\))?\s*===?\s*(["'])([^"'\\]{1,12})\1/g)) if (TIPKA.test(m[2])) nadjene.add(m[2]);
  // ['ArrowRight','ArrowLeft'].includes(e.key) i case 'Escape':
  for (const t of izvori) for (const m of t.matchAll(/\[([^\]]{3,120})\]\.includes\((?:\w+\.)?(?:key|k|code)\b|\bcase\s*(["'][^"'\\]{1,12}["'])\s*:/g)) for (const k of (m[1] ?? m[2]).matchAll(/["']([^"'\\]{1,12})["']/g)) if (TIPKA.test(k[1]) && (m[1] || k[1].length > 1)) nadjene.add(k[1]);
  return [...nadjene].sort();
}

/**
 * Probni podaci uzora koji se kod nas još vide. Riječ mora biti cijela: „Ana” nije ostatak u riječi „analiza”.
 * @param {{ opis: string, tekst: string }[]} vidljivo
 * @param {string[]} probni
 */
export function ostaciUzora(vidljivo, probni) {
  const razlike = [];
  for (const vrijednost of probni) {
    const cijela = new RegExp(`(?<![\\p{L}\\p{N}])${vrijednost.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u");
    // Najdublji element je mjesto; preci isti tekst samo sadrže.
    const mjesta = vidljivo.filter((v) => cijela.test(v.tekst));
    const mjesto = mjesta.sort((a, b) => a.tekst.length - b.tekst.length)[0];
    if (mjesto) razlike.push({ vrsta: "probni", uzor: null, nas: null, svojstvo: "probni podatak uzora", prije: vrijednost, poslije: `vidi se kod nas (${mjesto.opis})` });
  }
  return razlike;
}

/** Odvaja dogovorena odstupanja; `iskoristeno` (redni broj → razlike) pamti što je prihvaćeno. Razlika bez elementa (adresa, konzola) ne može se prihvatiti. */
export function primijeniOdstupanja(razlike, odstupanja, iskoristeno) {
  return razlike.filter((r) => {
    const i = odstupanja.findIndex((o, n) => {
      const svojstvo = o.svojstvo === "*" || o.svojstvo === r.svojstvo || o.svojstvo === skupno(r.svojstvo) || o.svojstvo === r.vrsta;
      return svojstvo && Boolean(r.uzor?.odstupanja.includes(n) || r.nas?.odstupanja.includes(n));
    });
    if (i >= 0) iskoristeno.set(i, [...(iskoristeno.get(i) ?? []), r]);
    return i < 0;
  });
}

/** Četiri strane ili dva smjera istog svojstva jedan su uzrok: `row-gap` i `column-gap` su `gap`. */
function skupno(svojstvo) {
  return svojstvo
    .replace(/\b(padding|margin|scroll-margin|scroll-padding)-(top|right|bottom|left)$/, "$1")
    .replace(/\bborder-(top|right|bottom|left)-(color|width|style)$/, "border-$2")
    .replace(/\bborder-(top|bottom)-(left|right)-radius$/, "border-radius")
    .replace(/\b(row|column)-gap$/, "gap");
}

/** Dugačke vrijednosti krate se oko mjesta na kojem se počinju razlikovati. */
function kratko(prije, poslije, n = 90) {
  if (prije.length <= n && poslije.length <= n) return [prije, poslije];
  let i = 0;
  while (i < prije.length && prije[i] === poslije[i]) i++;
  const od = i > 40 ? i - 20 : 0;
  return [prije, poslije].map((t) => `${od > 0 ? "…" : ""}${t.slice(od, od + n)}${t.length > od + n ? "…" : ""}`);
}

/** Skuplja iste uzroke s raznih širina, tema i stanja u jedan redak. */
/** Najkraći opis, dakle put s najmanje koraka, ide prvi. Redoslijed kojim su mjesta nađena ovisi o opterećenju računala. */
export const poredana = (mjesta) => [...mjesta].toSorted((a, b) => a.length - b.length || (a < b ? -1 : 1));

export class Zbirka {
  #redci = new Map();
  #mjerenja = new Set();
  /** Poziva se i kad razlika nema, da se zna gdje je sve mjereno. Vraća koliko je uzroka novo. */
  dodaj(razlike, gdje) {
    const prije = this.#redci.size;
    this.#mjerenja.add(gdje);
    for (const r of razlike) {
      const e = r.uzor ?? r.nas;
      const mjesto = e ? (e.klase ? opis({ ...e, tekst: "", ime: "" }) : e.opis) : "";
      const vrijednost = r.vrsta === "polozaj" ? "" : `${r.prije}→${r.poslije}`;
      // Isti uzrok na više elemenata jedan je redak; razlika u elementu ili tekstu ostaje svoja.
      const svojstvo = r.vrsta === "stil" ? skupno(r.svojstvo) : r.svojstvo;
      const kljuc = r.vrsta === "stil" || r.vrsta === "pokret" ? `${r.vrsta}|${svojstvo}|${vrijednost}` : r.vrsta === "polozaj" ? `polozaj|${r.u ?? mjesto}` : r.vrsta === "probni" ? `probni|${r.prije}` : `${r.vrsta}|${mjesto}|${svojstvo}|${vrijednost}`;
      if (!this.#redci.has(kljuc)) this.#redci.set(kljuc, { ...r, svojstvo, mjesta: new Set(), gdje: new Set() });
      const z = this.#redci.get(kljuc);
      z.mjesta.add(mjesto);
      z.gdje.add(gdje);
    }
    return this.#redci.size - prije;
  }
  get broj() { return this.#redci.size; }
  redci() {
    return [...this.#redci.values()].map((z) => {
      const mjesta = [...z.mjesta];
      const gdje = z.gdje.size === this.#mjerenja.size ? "svugdje" : poredana(z.gdje).slice(0, 3).join("; ") + (z.gdje.size > 3 ? ` i još ${z.gdje.size - 3}` : "");
      const sto = z.vrsta === "element" && (z.prije === "" || z.poslije === "") ? `${z.svojstvo}: ${z.prije || z.poslije}` : `${mjesta.slice(0, 2).join(", ")}${mjesta.length > 2 ? ` i još ${mjesta.length - 2}` : ""}${z.u ? ` (u ${z.u})` : ""}${mjesta[0] ? "  " : ""}${z.svojstvo}: ${kratko(z.prije, z.poslije).join(" → ")}`;
      return `${z.vrsta.padEnd(9)} ${sto}  [${gdje}]`;
    });
  }
}
