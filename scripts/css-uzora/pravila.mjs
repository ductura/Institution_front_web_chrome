// Koje elemente mijenja miš ili fokus, čitano iz stilskih pravila stranice (:hover, :active, :focus…).
// Funkcije se izvode u pregledniku, a `mete` i u testovima. Svaka mora biti samostalna: šalju se kao tekst.

/**
 * Selektori elemenata na koje treba doći da bi selektor sa stanjem `ime` proradio: `tr:hover td` → `tr`,
 * `#w:hover #u` → `#w`, `.a:is(:hover,.b)` → `.a`. Kad se točna meta ne može odrediti, vraća se šira, nikad uža.
 * @param {string} selektor  @param {string} ime  npr. "hover"  @returns {string[]}
 */
export function mete(selektor, ime) {
  const STANJE = /:(hover|active|focus|focus-visible|focus-within)(?![\w-])/;
  const trazeno = new RegExp(`:${ime}(?![\\w-])`);
  /** Dijelovi teksta na najvišoj razini; `granica` kaže počinje li na mjestu i razdjelnik (duljina) ili ne (0). */
  const reci = (t, granica) => {
    const dijelovi = [];
    let [pocetak, dubina, navodnik] = [0, 0, ""];
    for (let i = 0; i < t.length; i++) {
      const z = t[i];
      if (z === "\\") { i++; continue; }
      if (navodnik) { if (z === navodnik) navodnik = ""; continue; }
      if (z === '"' || z === "'") { navodnik = z; continue; }
      const n = dubina === 0 ? granica(t, i) : 0;
      if (n > 0) { dijelovi.push({ tekst: t.slice(pocetak, i), iza: t.slice(i, i + n) }); i += n - 1; pocetak = i + 1; continue; }
      if (z === "(" || z === "[") dubina++; else if (z === ")" || z === "]") dubina--;
    }
    dijelovi.push({ tekst: t.slice(pocetak), iza: "" });
    return dijelovi;
  };
  const poZarezu = (t) => reci(t, (x, i) => (x[i] === "," ? 1 : 0)).map((d) => d.tekst.trim()).filter(Boolean);
  const slozeni = (t) => reci(t, (x, i) => { let n = i; while (/[\s>+~]/.test(x[n] ?? "")) n++; return n - i; });
  /**
   * Jednostavni dijelovi jednog složenog selektora: oznaka, klase, atributi i pseudoklase s argumentima. Čita se znak po
   * znak, jer izraz s ugniježđenim zagradama i navodnicima na neispravnom selektoru može trajati eksponencijalno.
   */
  const jednostavni = (t) => {
    const dijelovi = [];
    let [pocetak, dubina, navodnik] = [0, 0, ""];
    const zatvori = (kraj) => { if (kraj > pocetak) dijelovi.push(t.slice(pocetak, kraj)); pocetak = kraj; };
    for (let i = 0; i < t.length; i++) {
      const z = t[i];
      if (z === "\\") { i++; continue; }
      if (navodnik) { if (z === navodnik) navodnik = ""; continue; }
      if (z === '"' || z === "'") { navodnik = z; continue; }
      if (dubina === 0 && (z === "[" || (z === ":" && !(t[i - 1] === ":" && pocetak === i - 1)))) zatvori(i);
      if (z === "(" || z === "[") dubina++; else if ((z === ")" || z === "]") && dubina > 0 && --dubina === 0) zatvori(i + 1);
    }
    zatvori(t.length);
    return dijelovi;
  };
  const cist = (t) => jednostavni(t).filter((d) => !d.startsWith("::") && !(d.startsWith(":") && STANJE.test(d))).join("") || "*";
  const izlaz = [];
  for (const s of poZarezu(selektor)) {
    if (!trazeno.test(s)) continue;
    let prije = "";
    for (const { tekst, iza } of slozeni(s)) {
      const dijelovi = jednostavni(tekst);
      const ovdje = cist(tekst);
      // Klizač je dio preglednika, a ne element na koji se može doći.
      const klizac = /::-webkit-(scrollbar|resizer)/.test(tekst);
      for (const d of klizac ? [] : dijelovi) {
        // Isti tekst u imenu klase (`.hover\\:x`) ili u vrijednosti atributa nije stanje.
        if (!d.startsWith(":") || !trazeno.test(d)) continue;
        const [, vrsta, unutra] = /^::?([\w-]+)\(([\s\S]*)\)$/.exec(d) ?? [];
        if (vrsta === undefined) { izlaz.push(prije + ovdje); continue; }
        if (vrsta === "host") { izlaz.push(":host"); continue; }
        if (vrsta === "not") izlaz.push(prije + ovdje);
        for (const dio of poZarezu(vrsta.startsWith("nth-") ? unutra.split(/\bof\s+/)[1] ?? "" : unutra)) {
          for (const m of mete(dio, ime)) {
            if (vrsta === "has") { izlaz.push(/^[+~]/.test(m) ? m.replace(/^[+~]\s*/, "") : `${prije}${ovdje} :is(${m.replace(/^>\s*/, "")})`); continue; }
            const zadnji = trazeno.test(slozeni(dio).at(-1).tekst);
            // Kod :not(:hover) meta je sam element, koji je već dodan.
            if (zadnji && vrsta === "not") continue;
            izlaz.push(zadnji ? `${prije}${ovdje}:is(${m})` : m);
          }
        }
      }
      prije += (tekst === "" ? "" : ovdje) + iza;
    }
  }
  return [...new Set(izlaz)];
}

/** Sva pravila čiji selektor sadrži `uzorak`, i ona unutar @media, @supports, @layer, @import i ugniježđena. */
export function pravila(uzorak) {
  const u = window.__uzor;
  const nadjena = [];
  const necitljivi = [];
  const hodaj = (popis, roditelj, korijen) => {
    for (const p of popis) {
      let sam = roditelj;
      if (p.selectorText) {
        sam = !roditelj ? p.selectorText : p.selectorText.includes("&") ? p.selectorText.replaceAll("&", `:is(${roditelj})`) : `:is(${roditelj}) :is(${p.selectorText})`;
        if (uzorak.test(sam)) nadjena.push({ selektor: sam, korijen });
      }
      if (p instanceof CSSImportRule) { try { hodaj(p.styleSheet?.cssRules ?? [], "", korijen); } catch { necitljivi.push(p.href); } } else if (p.cssRules) hodaj(p.cssRules, sam, korijen);
    }
  };
  for (const korijen of [document, ...u.elementi.map((e) => e.shadowRoot).filter(Boolean)]) for (const l of [...korijen.styleSheets, ...korijen.adoptedStyleSheets]) { try { hodaj(l.cssRules, "", korijen); } catch { necitljivi.push(l.href ?? "?"); } }
  return { nadjena, necitljivi };
}

/**
 * Elementi na koje treba doći mišem jer ih pogađa pravilo s :hover ili :active. `dodatni` su brojevi elemenata koje je
 * tražila druga strana: pravilo koje ima samo jedna strana upravo je razlika.
 */
export function osjetljivi({ dodatni, preskoci }) {
  const u = window.__uzor;
  const { nadjena, necitljivi } = u.pravila(/:(hover|active)(?![\w-])/);
  const neispitivo = new Set();
  const oblik = (e) => (e ? `${e.tagName.toLowerCase()}.${[...e.classList].sort().join(".")}` : "");
  const po = new Map(dodatni.map((b) => [b, { hover: false, active: false, znak: [] }]));
  for (const { selektor, korijen } of nadjena) {
    if (/::(slotted|part)\(|:scope(?![\w-])/.test(selektor)) { neispitivo.add(selektor); continue; }
    for (const ime of ["hover", "active"]) for (const m of u.mete(selektor, ime)) {
      let popis;
      if (/^:host(\([^)]*\))?[^\s>+~]*$/.test(m)) popis = [korijen.host]; else try { popis = korijen.querySelectorAll(m); } catch { neispitivo.add(selektor); continue; }
      for (const e of popis) {
        const broj = u.brojevi.get(e);
        if (broj === undefined || u.elementi[broj] !== e) continue;
        if (!po.has(broj)) po.set(broj, { hover: false, active: false, znak: [] });
        const z = po.get(broj);
        z[ime] = true;
        z.znak.push(`${ime} ${selektor}`);
      }
      // Dva retka istog oblika nisu isti ako im pravilo pogađa različit sadržaj (npr. prazna oznaka vidljiva samo uz miš).
      const pogodeni = new Set([...popis].filter((e) => po.has(u.brojevi.get(e))));
      let djeca = [];
      try { djeca = korijen.querySelectorAll(selektor.replace(/:(hover|active)(?![\w-])/g, "").replace(/::[\w-]+(\([^()]*\))?/g, "")); } catch { /* npr. :not(:hover) bez stanja nije selektor */ }
      for (const d of djeca) for (let e = d.parentElement; e; e = e.parentElement) if (pogodeni.has(e)) po.get(u.brojevi.get(e)).znak.push(`${ime} na ${oblik(d)}`);
    }
  }
  const modalni = [...document.querySelectorAll("dialog:modal")].at(-1);
  const popis = [...po].sort(([a], [b]) => a - b).map(([broj, z]) => {
    const e = u.elementi[broj];
    const r = e.getBoundingClientRect();
    const vidljiv = r.width > 0 && r.height > 0 && getComputedStyle(e).visibility === "visible";
    return {
      broj, hover: z.hover, active: z.active, znak: [...new Set(z.znak)].sort().join("|"), oblik: `${oblik(e)}¦${oblik(e.parentElement)}`, opis: u.opisi(e), bezMisa: getComputedStyle(e).pointerEvents === "none",
      izuzeta: preskoci.findIndex((x) => e.closest(x)), nedostupna: e.closest("[inert]") || (modalni && !modalni.contains(e)) ? "iza otvorenog prozora" : vidljiv ? "" : "nije vidljiv",
    };
  });
  return { popis, necitljivi, neispitivo: [...neispitivo] };
}

/**
 * Elementi koji nisu kontrole, a mogli bi reagirati jer radnju sluša njihov predak, `document` ili `window`. Izvana se ne
 * vidi na što takav slušač reagira, pa se pokušava. Vraća samo one koje miš pogađa izravno; dublji od njih i sami su ovdje.
 */
export function pokusaji({ kontrole, preskoci, vrste }) {
  const u = window.__uzor;
  const zauzeti = new Set(kontrole.map((b) => u.elementi[b]));
  const veliki = new Set(kontrole.filter((b) => u.elementi[b].textContent.length > 60 && !u.elementi[b].matches("a,button,label,summary,[role]")).map((b) => u.elementi[b]));
  const oblik = (e) => (e ? `${e.tagName.toLowerCase()}.${[...e.classList].sort().join(".")}` : "");
  const redni = new Map();
  const nadjeni = [];
  u.elementi.forEach((e, broj) => {
    if (zauzeti.has(e) || e === document.body || e === document.documentElement || e instanceof SVGElement || e.tagName === "IFRAME" || preskoci.some((x) => e.closest(x)) || !e.checkVisibility({ visibilityProperty: true })) return;
    // Unutar gumba ili retka koji i sam sluša radnja je već ispitana, a veliki okvir sluša upravo svoju djecu.
    let predak = null;
    for (let p = e.parentElement; p; p = p.parentElement) if (zauzeti.has(p)) { predak = p; break; }
    if (predak && !veliki.has(predak)) return;
    const skupina = `pokušaj¦${oblik(e)}¦${oblik(e.parentElement)}¦${[...e.attributes].map((a) => a.name).filter((n) => /^(data-|role|title)/.test(n)).sort().join()}`;
    const n = redni.get(skupina) ?? 0;
    redni.set(skupina, n + 1);
    nadjeni.push({ broj, opis: u.opisi(e), skupina, kljuc: `${skupina}¦${n}`, klik: vrste.includes("click"), mis: vrste.includes("mis") });
  });
  return nadjeni;
}

/** Radnje mišem koje sluša netko izvan same kontrole: `window`, `document` ili veliki okvir. */
export function slusaciIzvana() {
  const u = window.__uzor;
  const vrste = new Set();
  const uzmi = (cilj, popis) => { for (const v of ["click", "pointerdown", "mousedown", "pointerup", "mouseup", "mouseover", "mousemove", "pointerover", "pointermove"]) if (popis?.has(v) || typeof cilj[`on${v}`] === "function") vrste.add(/over|move/.test(v) ? "mis" : "click"); };
  for (const c of [window, document, document.documentElement, document.body]) uzmi(c, u.slusaVani.get(c) ?? u.slusa.get(c));
  for (const e of u.elementi) if (e.children.length > 0 && e.textContent.length > 60 && !e.matches("a,button,label,summary,[role]")) uzmi(e, u.slusa.get(e));
  return [...vrste];
}

/** Elementi, osim onoga u fokusu, kojima je pravilo s :focus… počelo ili prestalo vrijediti od zadnjeg poziva. */
export function dirnuti() {
  const u = window.__uzor;
  const sada = new Set();
  for (const { selektor, korijen } of u.pravila(/:focus(-visible|-within)?(?![\w-])/).nadjena) {
    // Pseudoelement nema svoj element; mjeri se uz onaj kojem pripada.
    try { for (const e of korijen.querySelectorAll(selektor.replace(/::[\w-]+(\([^()]*\))?/g, ""))) sada.add(e); } catch { /* selektor koji ovaj preglednik ne zna ne vrijedi ni na stranici */ }
  }
  const prije = u.uFokusu ?? new Set();
  u.uFokusu = sada;
  return [...sada, ...prije].filter((e) => sada.has(e) !== prije.has(e) && e !== document.activeElement).map((e) => u.brojevi.get(e)).filter((b) => b !== undefined);
}
