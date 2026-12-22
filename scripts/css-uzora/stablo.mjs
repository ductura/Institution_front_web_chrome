// Usporedba dvaju popisanih zaslona (uzor i naš): sparivanje elemenata i sažimanje razlika na uzroke.
// Čista logika bez preglednika; popis elemenata radi popis.mjs, a sve pokreće usporedi.mjs.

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
 * @returns {{ razlike: { vrsta: string, uzor: any, nas: any, svojstvo: string, prije: string, poslije: string }[], stilovi: { uzor: any, nas: any, roditelj: number }[], parova: number }}
 */
export function usporediStabla(uzor, nas) {
  const razlike = [];
  const stilovi = [];
  let parova = 0;
  const zapisi = (vrsta, a, b, svojstvo, prije, poslije) => razlike.push({ vrsta, uzor: a, nas: b, svojstvo, prije: String(prije), poslije: String(poslije) });
  /** Vraća je li u podstablu nađena razlika u položaju, da se predak ne javlja zbog djeteta. */
  const hodaj = (a, b, roditelj) => {
    parova++;
    if (a.oznaka !== b.oznaka) zapisi("element", a, b, "oznaka", a.oznaka, b.oznaka);
    if (a.tekst !== b.tekst) zapisi("tekst", a, b, "tekst", a.tekst, b.tekst);
    for (const k of new Set([...Object.keys(a.atributi), ...Object.keys(b.atributi)])) if (a.atributi[k] !== b.atributi[k]) zapisi("atribut", a, b, k, a.atributi[k] ?? "(nema)", b.atributi[k] ?? "(nema)");
    let moj = roditelj;
    if (a.sazetak !== b.sazetak) { moj = stilovi.length; stilovi.push({ uzor: a, nas: b, roditelj }); }
    let dolje = false;
    for (const [x, y] of spari(a.djeca, b.djeca)) {
      if (x && y) dolje = hodaj(x, y, moj) || dolje;
      else { dolje = true; if (x) zapisi("element", x, null, "nema kod nas", opis(x), ""); else zapisi("element", null, y, "nema u uzoru", "", opis(y)); }
    }
    const pomak = a.kutija.map((v, i) => Math.abs(v - b.kutija[i]));
    const drukcije = pomak.some((v) => v > 0.6);
    // Pomak se javlja uvijek, a veličina samo na najdubljem mjestu, jer je predak veći zbog djeteta.
    if (pomak[0] > 0.6 || pomak[1] > 0.6 || (drukcije && !dolje)) zapisi("polozaj", a, b, "x y š v", a.kutija.join(" "), b.kutija.join(" "));
    return dolje || drukcije;
  };
  hodaj(uzor, nas, -1);
  return { razlike, stilovi, parova };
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

/** Odvaja dogovorena odstupanja; `iskoristeno` pamti koja su nađena. */
export function primijeniOdstupanja(razlike, odstupanja, iskoristeno) {
  return razlike.filter((r) => {
    const i = odstupanja.findIndex((o, n) => {
      const svojstvo = o.svojstvo === "*" || o.svojstvo === r.svojstvo || o.svojstvo === r.vrsta;
      return svojstvo && (o.selektor === undefined || r.uzor?.odstupanja.includes(n) || r.nas?.odstupanja.includes(n));
    });
    if (i >= 0) iskoristeno.add(i);
    return i < 0;
  });
}

const kratko = (t, n = 90) => (t.length > n ? `${t.slice(0, n)}…` : t);

/** Skuplja iste uzroke s raznih širina, tema i stanja u jedan redak. */
export class Zbirka {
  #redci = new Map();
  dodaj(razlike, gdje) {
    for (const r of razlike) {
      const e = r.uzor ?? r.nas;
      const mjesto = e ? `${e.oznaka}${e.id ? `#${e.id}` : ""}${e.klase.map((k) => `.${k}`).join("")}` : "";
      const vrijednost = r.vrsta === "polozaj" ? "" : `${r.prije}→${r.poslije}`;
      // Isti uzrok na više elemenata jedan je redak; razlika u elementu ili tekstu ostaje svoja.
      const kljuc = r.vrsta === "stil" ? `stil|${r.svojstvo}|${vrijednost}` : `${r.vrsta}|${mjesto}|${r.svojstvo}|${vrijednost}`;
      if (!this.#redci.has(kljuc)) this.#redci.set(kljuc, { ...r, mjesta: new Set(), gdje: new Set() });
      const z = this.#redci.get(kljuc);
      z.mjesta.add(mjesto);
      z.gdje.add(gdje);
    }
  }
  get broj() { return this.#redci.size; }
  redci(kombinacija) {
    return [...this.#redci.values()].map((z) => {
      const mjesta = [...z.mjesta];
      const gdje = z.gdje.size === kombinacija ? "svugdje" : [...z.gdje].slice(0, 3).join("; ") + (z.gdje.size > 3 ? ` i još ${z.gdje.size - 3}` : "");
      const sto = z.vrsta === "element" && (z.prije === "" || z.poslije === "") ? `${z.svojstvo}: ${z.prije || z.poslije}` : `${mjesta.slice(0, 2).join(", ")}${mjesta.length > 2 ? ` i još ${mjesta.length - 2}` : ""}  ${z.svojstvo}: ${kratko(z.prije)} → ${kratko(z.poslije)}`;
      return `${z.vrsta.padEnd(9)} ${sto}  [${gdje}]`;
    });
  }
}
