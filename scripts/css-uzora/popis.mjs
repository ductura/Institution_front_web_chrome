// Funkcije koje se izvode u pregledniku. Svaka mora biti samostalna: Playwright je šalje kao tekst.

/**
 * Izvodi se prije skripti stranice, u svakom okviru. Bilježi ono što se poslije ne može pročitati
 * (pokrenute animacije, glatko pomicanje, ispis, novi prozor) i uklanja slučajnost.
 */
export function uvod() {
  const u = (window.__uzor = { raf: window.requestAnimationFrame.bind(window), elementi: [], brojevi: new WeakMap(), zapis: [], zapisa: 0, dogadaji: [], slusa: new WeakMap(), slusaVani: new Map(), promjene: 0, podMisem: [], promijenjeni: new Set(), miruje: false });
  // Isti niz „slučajnih” brojeva na obje strane.
  let s = 1;
  Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const bajt = () => Math.floor(Math.random() * 256);
  Crypto.prototype.getRandomValues = (niz) => { const b = new Uint8Array(niz.buffer, niz.byteOffset, niz.byteLength); for (let i = 0; i < b.length; i++) b[i] = bajt(); return niz; };
  if (Crypto.prototype.randomUUID) Crypto.prototype.randomUUID = () => "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (z) => (z ^ (bajt() & (15 >> (z / 4)))).toString(16));

  const vidjene = new WeakSet();
  const osobine = (k) => Object.fromEntries(Object.entries(k).filter(([x]) => !["computedOffset", "composite"].includes(x)).sort(([a], [b]) => (a < b ? -1 : 1)));
  /**
   * Zadano trajanje, krivulja i odgoda prijelaza. Prijelaz koji se okrene na pola preglednik skrati prema trenutku
   * okretanja, pa njegovo stvarno trajanje ovisi o brzini računala, a ne o stranici.
   */
  const zadano = (a, t) => {
    const c = getComputedStyle(a.effect.target, a.effect.pseudoElement);
    const dijelovi = (v) => v.split(/,\s*(?![^(]*\))/);
    const ime = a.transitionProperty;
    const i = dijelovi(c.transitionProperty).findLastIndex((p) => p === "all" || p === ime || ime.startsWith(`${p}-`) || (p.startsWith("border") && ime.startsWith("border")));
    if (i < 0) return t;
    const uzmi = (v) => { const d = dijelovi(v); return d[i % d.length]; };
    const ms = (v) => Math.round(parseFloat(v) * (v.endsWith("ms") ? 1 : 1000) * 100) / 100;
    return { ...t, duration: ms(uzmi(c.transitionDuration)), easing: uzmi(c.transitionTimingFunction), delay: ms(uzmi(c.transitionDelay)) };
  };
  u.zabiljezi = (a) => {
    if (vidjene.has(a) || !a.effect?.target) return;
    vidjene.add(a);
    const prijelaz = a instanceof CSSTransition;
    const t = prijelaz ? zadano(a, a.effect.getTiming()) : a.effect.getTiming();
    const css = a instanceof CSSAnimation;
    const kadrovi = a.effect.getKeyframes();
    u.zapisa++;
    u.zapis.push({
      cilj: a.effect.target, pseudo: a.effect.pseudoElement ?? "", vrsta: prijelaz ? "transition" : css ? "animation" : "skripta",
      ime: prijelaz ? a.transitionProperty : css ? a.animationName : "",
      // Kod @keyframes krivulja vrijedi između kadrova, pa se čita iz njih.
      vrijeme: `${t.duration}ms ${css ? [...new Set(kadrovi.map((k) => k.easing))].join("|") : t.easing} odgoda ${t.delay}ms${t.iterations === 1 ? "" : ` ×${t.iterations}`}${t.direction === "normal" ? "" : ` ${t.direction}`}${prijelaz || t.fill === "none" ? "" : ` ${t.fill}`}${a.playbackRate === 1 ? "" : ` brzina ${a.playbackRate}`}`,
      kadrovi: prijelaz || css ? "" : JSON.stringify(kadrovi.map(osobine)),
    });
  };
  /**
   * Pamti elemente kojima se :hover promijenio dok je pokazivač mirovao: pomaknuo se sadržaj ispod njega. Kad će to
   * preglednik primijetiti, ovisi o njegovu taktu, pa takvi prijelazi ponekad izostanu i na istoj stranici.
   */
  u.provjeriMis = () => {
    const sada = [...document.querySelectorAll(":hover")];
    if (u.miruje) for (const [x, y] of [[sada, u.podMisem], [u.podMisem, sada]]) for (const e of x) if (!y.includes(e)) u.promijenjeni.add(e);
    u.podMisem = sada;
  };
  const uhvati = (e) => {
    u.provjeriMis();
    for (const a of e.target.getAnimations?.({ subtree: true }) ?? []) u.zabiljezi(a);
  };
  addEventListener("transitionrun", uhvati, true);
  addEventListener("animationstart", uhvati, true);
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...x) { const a = animate.apply(this, x); u.zabiljezi(a); return a; };

  // Glatko pomicanje bilježi se kao animacija, a izvodi odmah: inače položaj ovisi o brzini računala.
  const glatko = (objekt, ime) => {
    const izvorna = objekt[ime];
    objekt[ime] = function (...x) {
      const i = ime === "scrollIntoView" ? 0 : x.length - 1;
      const o = x[i];
      const el = this === window ? document.scrollingElement : this;
      const ponasanje = (typeof o === "object" && o?.behavior) || "auto";
      if (ponasanje === "smooth" || (ponasanje === "auto" && el && getComputedStyle(el).scrollBehavior === "smooth")) u.zapis.push({ cilj: el, pseudo: "", vrsta: "pomicanje", ime, vrijeme: "glatko", kadrovi: "" });
      if (typeof o === "object" && o !== null) x[i] = { ...o, behavior: "instant" };
      else if (ime === "scrollIntoView") x = [{ block: o === false ? "end" : "start", behavior: "instant" }];
      else if (x.length === 2) x = [ime === "scrollBy" ? { left: x[0], top: x[1], behavior: "instant" } : { left: x[0], top: x[1], behavior: "instant" }];
      return izvorna.apply(this, x);
    };
    return izvorna;
  };
  u.pomakni = glatko(Element.prototype, "scrollIntoView");
  for (const ime of ["scroll", "scrollTo", "scrollBy"]) { glatko(Element.prototype, ime); glatko(window, ime); }

  window.print = () => { u.dogadaji.push("ispis"); };
  window.open = (adresa = "") => { u.dogadaji.push(`novi prozor ${String(adresa).split("/").pop()}`); return null; };

  // Koji element što sluša: tako se nalaze kontrole koje nisu gumbi ni poveznice.
  const dodaj = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (vrsta, ...x) {
    const cilj = this ?? window;
    if (cilj instanceof Element) { if (!u.slusa.has(cilj)) u.slusa.set(cilj, new Set()); u.slusa.get(cilj).add(vrsta); }
    else if (cilj === window || cilj === document) { if (!u.slusaVani.has(cilj)) u.slusaVani.set(cilj, new Set()); u.slusaVani.get(cilj).add(vrsta); }
    return dodaj.call(cilj, vrsta, ...x);
  };
  dodaj.call(document, "DOMContentLoaded", () => new MutationObserver((m) => { u.promjene += m.length; }).observe(document, { subtree: true, childList: true, attributes: true, characterData: true }));
}

/** Prije pomaka pokazivača `krece` je true, a kad se zaslon nakon njega smiri false. */
export const pokazivac = (krece) => { const u = window.__uzor; u.provjeriMis(); u.miruje = !krece; };

/**
 * Je li prijelaz svojstva `ime` posljedica pravila s :hover na elementu ispod kojeg se, uz miran pokazivač, pomaknuo
 * sadržaj. Element se zadaje brojem iz zadnjeg popisa ili rednim brojem zapisa, jer ga u dokumentu više ne mora biti.
 */
export function odMisa({ broj, redni, ime }) {
  const u = window.__uzor;
  const cilj = redni === undefined ? u.elementi[broj] : u.ciljevi[redni];
  if (!cilj || u.bezMisa.size === 0) return false;
  const pravila = [];
  const hodaj = (popis, roditelj) => {
    for (const p of popis) {
      let sam = roditelj;
      if (p.selectorText) {
        sam = roditelj ? (p.selectorText.includes("&") ? p.selectorText.replaceAll("&", `:is(${roditelj})`) : `:is(${roditelj}) :is(${p.selectorText})`) : p.selectorText;
        if (sam.includes(":hover") && [...p.style].some((k) => k === ime || k.startsWith("--"))) pravila.push(sam.replace(/::[\w-]+(\([^)]*\))?/g, "").replace(/:hover/g, ":not(#_#_)"));
      }
      if (p.cssRules) hodaj(p.cssRules, sam);
    }
  };
  for (const l of [...document.styleSheets, ...document.adoptedStyleSheets]) { try { hodaj(l.cssRules, ""); } catch { /* list s drugog izvora */ } }
  const osjetljiv = (e) => pravila.some((s) => { try { return e.matches(s); } catch { return false; } });
  // Boja se nasljeđuje, pa pravilo može biti i na pretku.
  for (let e = cilj; e; e = e.parentElement) if (osjetljiv(e) && [...u.bezMisa].some((x) => x.contains(e))) return true;
  return false;
}

/**
 * Jedan krug smirivanja: bilježi pa dovršava prijelaze, a beskonačne animacije vraća na početak.
 * Vraća je li krug prošao bez ijedne promjene i slaže li se :hover s onim što je pod pokazivačem.
 */
export async function smiri(mis) {
  const u = window.__uzor;
  await document.fonts.ready;
  await Promise.all([...document.images].map((i) => (i.complete || i.loading === "lazy" ? null : new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); setTimeout(r, 3000); }))));
  const pomaci = () => { let z = `${scrollX},${scrollY}`; for (const e of u.pomicni ?? []) z += `;${e.scrollLeft},${e.scrollTop}`; return z; };
  let mirno = true;
  const prije = [u.promjene, pomaci()].join();
  for (const a of document.getAnimations()) {
    u.zabiljezi(a);
    try {
      if (a.effect?.getComputedTiming().endTime === Infinity) { if (a.playState !== "paused" || a.currentTime !== 0) { a.pause(); a.currentTime = 0; mirno = false; } } else if (a.playState === "running") { a.finish(); mirno = false; }
    } catch { /* animacija vezana uz pomicanje nema kraj */ }
  }
  await new Promise((r) => { u.raf(() => u.raf(r)); });
  if ([u.promjene, pomaci()].join() !== prije || document.getAnimations().some((a) => a.playState === "running")) mirno = false;
  u.provjeriMis();
  const pod = mis ? document.elementFromPoint(mis.x, mis.y) : null;
  // Kasni i element koji je prekriven, a preglednik ga još drži pod pokazivačem. Oznaka drži i svoju kontrolu.
  const visak = pod && [...document.querySelectorAll(":hover")].some((e) => !e.contains(pod) && !(e.labels?.length > 0));
  return { mirno, misKasni: pod !== null && (visak || !pod.matches(":hover")) };
}

/**
 * Svojstva koja stranica igdje postavlja (stilski listovi, `style`, animacije), a nisu među poznatima. Ostala ovise samo
 * o oznaci i atributima, koji se ionako uspoređuju, pa se ne čitaju: to je najveći dio trajanja usporedbe.
 */
export function postavljena(poznata) {
  const u = window.__uzor;
  const nova = new Set();
  const sva = getComputedStyle(document.documentElement);
  const uzmi = (d) => { for (const k of d) if (!k.startsWith("--")) nova.add(k); if (d.getPropertyValue("all")) for (const k of sva) nova.add(k); };
  const hodaj = (pravila) => { for (const p of pravila) { if (p.style) uzmi(p.style); if (p instanceof CSSImportRule) hodaj(p.styleSheet?.cssRules ?? []); if (p.cssRules) hodaj(p.cssRules); } };
  const listovi = [...document.styleSheets, ...document.adoptedStyleSheets];
  const broj = listovi.map((l) => { try { return l.cssRules.length; } catch { return -1; } }).join();
  if (u.listova !== broj) {
    // List s drugog izvora nije čitljiv, pa se tada čita sve.
    for (const l of listovi) { try { hodaj(l.cssRules); } catch { for (const k of sva) nova.add(k); } }
    u.listova = broj;
  }
  for (const e of document.querySelectorAll("[style]")) uzmi(e.style);
  for (const z of u.zapis) if (z.vrsta === "skripta") for (const k of JSON.parse(z.kadrovi)) for (const x of Object.keys(k)) nova.add(x.replace(/[A-Z]/g, (v) => `-${v.toLowerCase()}`));
  const ima = new Set(poznata);
  return [...nova].filter((k) => !ima.has(k) && !k.startsWith("--"));
}

/**
 * Popisuje elemente ispod korijena i pamti stablo u stranici; vraća samo sažetke. Puno stablo i stilovi
 * dohvaćaju se tek kad se sažeci dviju strana razlikuju, jer svi zajedno zauzimaju više od gigabajta.
 */
export function popisi({ bezStila, svojstva: postavljena, korijeni, omotaci, odstupanja, nazivi, kljuc, preskoci = [] }) {
  const u = window.__uzor;
  const PRESKOCI = new Set(["SCRIPT", "STYLE", "TEMPLATE", "LINK", "META", "NOSCRIPT"]);
  // Kutija se uspoređuje zasebno; logička svojstva ponavljaju fizička.
  const KUTIJA = /^(width|height|top|right|bottom|left|perspective-origin|transform-origin)$|(^|-)(block|inline)(-|$)/;
  // Ime klase, id i data-* nisu vidljivi; njihov učinak mjere stilovi i radnje.
  const IZVAN = /^(class|id|style|nonce|value|checked|selected|open|for|xmlns.*|data-.*|on.*)$/;
  const POVEZNICE = /^aria-(labelledby|describedby|controls|owns|activedescendant|details)$/;
  const zbroj = (t, h1 = 0xdeadbeef, h2 = 0x41c6ce57) => {
    for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
  const cisto = (t) => t.replace(/\s+/g, " ").trim();
  const adresa = (t) => (t.startsWith("data:") ? `data:${zbroj(t)}` : t.split("/").pop());
  const UVIJEK = /^(display|visibility|opacity|color|animation-name|transform)$/;
  const trazena = new Set(postavljena);
  // `margin-inline` u stilu znači da se čitaju sve fizičke strane te obitelji.
  const obitelji = [...new Set(postavljena.filter((k) => /-(block|inline)(-|$)/.test(k)).map((k) => k.split(/-(?:block|inline)(?:-|$)/)[0]))];
  const SVOJSTVA = [...getComputedStyle(document.documentElement)].filter((k) => !k.startsWith("--") && !KUTIJA.test(k) && (trazena.has(k) || UVIJEK.test(k) || obitelji.some((o) => k.startsWith(`${o}-`))));
  const zamjene = Object.entries(nazivi);
  u.vrijednost = (k, v) => {
    if (v.includes("url(")) v = v.replace(/url\("([^"]*)"\)/g, (_, x) => `url(${adresa(x)})`);
    for (const [nase, uzorovo] of zamjene) v = v.replaceAll(nase, uzorovo);
    return kljuc && k === "animation-name" ? v.replaceAll(new RegExp(`(^|, )${kljuc}-`, "g"), "$1") : v;
  };
  // Oblici unutar ikone (path, circle, g) imaju samo svojstva crtanja; za ostala bi trebalo triput više vremena.
  const CRTEZ = SVOJSTVA.filter((k) => /^(fill|stroke|marker|mask|clip|animation|transition|transform|translate|rotate|scale|offset|text-rendering|shape-rendering|stop|flood|lighting)|^(color|opacity|visibility|display|d|cx|cy|r|rx|ry|x|y|filter|cursor|pointer-events|paint-order|vector-effect|mix-blend-mode|will-change|backface-visibility|dominant-baseline)$/.test(k));
  const OBLIK = new Set(["path", "circle", "rect", "line", "polyline", "polygon", "ellipse", "g", "use", "stop", "defs"]);
  // Element kojeg nema na zaslonu nema ni izgleda; mjeri se kad se prikaže.
  u.svojstva = (e) => (!e.checkVisibility() && getComputedStyle(e).display !== "contents" ? ["display"] : e instanceof SVGElement && OBLIK.has(e.tagName) ? CRTEZ : SVOJSTVA);
  // Ishodište preobrazbe kao udio veličine, da promjena veličine ne bude dvostruko prijavljena.
  u.ishodiste = (c, k) => { const [x, y] = c.getPropertyValue(k).split(" ").map(parseFloat); const [w, h] = [parseFloat(c.width), parseFloat(c.height)]; return w > 0 && h > 0 ? `${Math.round((x / w) * 100)}% ${Math.round((y / h) * 100)}%` : ""; };
  u.pseudo = (e, svojstva) => (svojstva === CRTEZ || svojstva.length === 1 ? [""] : ["", "::before", "::after", ...(e.tagName === "DIALOG" && e.open ? ["::backdrop"] : []), ...(e.tagName === "INPUT" || e.tagName === "TEXTAREA" ? ["::placeholder"] : []), ...(e.tagName === "LI" || e.tagName === "SUMMARY" ? ["::marker"] : [])])
    .map((p) => [p, getComputedStyle(e, p || null)]).filter(([p, c]) => !((p === "::before" || p === "::after") && (c.content === "none" || c.content === "normal")));
  // Vrlo mnogo elemenata ima isti stil, pa se isti tekst zbraja samo jednom.
  const poznati = (u.poznati ??= new Map());
  // Kad se od zadnjeg popisa nije promijenilo ništa o čemu stil ovisi, zbroj stila vrijedi i dalje.
  const ovisiO = [postavljena.length, u.promjene, u.zapisa, document.getAnimations().length, innerWidth, innerHeight, location.hash, [...document.styleSheets].reduce((n, l) => { try { return n + l.cssRules.length; } catch { return n; } }, 0),
    [...document.querySelectorAll("input,select,textarea")].map((e) => `${e.checked}${e.value}`).join("|"), document.activeElement?.matches(":focus-visible"), document.querySelectorAll(":modal").length].join("¦");
  const oznaceni = [[...document.querySelectorAll(":hover")].at(-1), [...document.querySelectorAll(":active")].at(-1), document.activeElement];
  const isto = u.ovisiO === ovisiO && oznaceni.every((e, i) => e === u.oznaceni[i]);
  [u.ovisiO, u.oznaceni] = [ovisiO, oznaceni];
  if (!isto) u.zbrojevi = new WeakMap();
  const stil = (e) => {
    const vec = u.zbrojevi.get(e);
    if (vec !== undefined) return vec;
    let t = "";
    const svojstva = u.svojstva(e);
    for (const [p, c] of u.pseudo(e, svojstva)) {
      t += p;
      for (const k of svojstva) t += `${c.getPropertyValue(k)}|`;
      t += u.vrijednost("animation-name", c.animationName);
      if (c.transform !== "none" || c.animationName !== "none") t += u.ishodiste(c, "transform-origin");
    }
    let z = poznati.get(t);
    if (z === undefined) { z = zbroj(u.vrijednost("", kljuc ? t.replaceAll(`${kljuc}-`, "") : t)); poznati.set(t, z); }
    u.zbrojevi.set(e, z);
    return z;
  };
  u.elementi = [];
  u.brojevi = new WeakMap();
  u.pomicni = [];
  let ponasanje = "";
  const nadji = (id) => { const x = document.getElementById(id); return x ? cisto(x.getAttribute("aria-label") ?? x.textContent).slice(0, 80) : "(nema)"; };
  const obidi = (e, rx, ry, ostali) => {
    const r = e.getBoundingClientRect();
    const djeca = [];
    let tekst = "";
    const uzmi = (cvor) => {
      for (const d of cvor.childNodes) {
        if (d.nodeType === 3) tekst += d.data;
        if (d.nodeType !== 1 || PRESKOCI.has(d.tagName.toUpperCase()) || ostali.some((s) => d.matches(s))) continue;
        // Omotač kojeg uzor nema: njegova djeca pripadaju roditelju.
        if (omotaci.some((s) => d.matches(s))) uzmi(d); else djeca.push(d);
      }
    };
    uzmi(e.shadowRoot ?? e);
    const broj = u.elementi.push(e) - 1;
    u.brojevi.set(e, broj);
    const atributi = {};
    for (const { name, value } of e.attributes) {
      if (IZVAN.test(name)) continue;
      atributi[name] = POVEZNICE.test(name) ? value.split(/\s+/).map(nadji).join(" ") : name === "src" || name === "srcset" || (name === "href" && !(e instanceof HTMLAnchorElement)) ? adresa(value) : cisto(value).length > 300 ? zbroj(value) : cisto(value);
    }
    if ("value" in e && typeof e.value === "string" && !["BUTTON", "LI"].includes(e.tagName)) atributi.value = e.value;
    for (const k of ["checked", "selected", "indeterminate", "open"]) if (e[k] === true) atributi[k] = "da";
    if (e.matches(":modal")) atributi.modalno = "da";
    if (e.popover && e.matches(":popover-open")) atributi["otvoren popover"] = "da";
    if (e.tagName === "IMG") atributi.slika = e.complete ? `${e.naturalWidth}×${e.naturalHeight}` : "nije učitana";
    const c = getComputedStyle(e);
    if (e.scrollLeft || e.scrollTop || (/auto|scroll/.test(c.overflow) && (e.scrollHeight > e.clientHeight || e.scrollWidth > e.clientWidth))) u.pomicni.push(e);
    const pomak = `${Math.round(e.scrollLeft)} ${Math.round(e.scrollTop)}`;
    const n = {
      broj, oznaka: e.tagName.toLowerCase(), id: e.id, klase: [...e.classList], tekst: cisto(tekst), ime: e.getAttribute("aria-label") ?? "", atributi, pomak,
      kutija: [r.x - rx, r.y - ry, r.width, r.height].map((v) => Math.round(v * 100) / 100),
      sazetak: bezStila ? "" : stil(e), vidljiv: c.visibility === "visible" && r.width > 0 && r.height > 0,
      odstupanja: odstupanja.flatMap((o, i) => (o && e.closest(o) ? [i] : [])),
      djeca: [],
    };
    ponasanje += `<${n.oznaka} ${n.id} ${n.klase.join(".")} ${n.tekst} ${JSON.stringify(atributi)} ${pomak} ${c.display === "none" || c.visibility !== "visible"}`;
    n.djeca = djeca.map((d) => obidi(d, r.x, r.y, ostali));
    ponasanje += ">";
    n.potpis = zbroj(JSON.stringify([n.oznaka, n.id, n.klase, n.tekst, n.ime, n.djeca.map((d) => d.potpis)]));
    return n;
  };
  u.stabla = korijeni.map((k, i) => { const e = document.querySelector(k); return e ? obidi(e, 0, 0, korijeni.filter((_, n) => n !== i)) : null; });
  u.opisi = (e) => `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}${[...e.classList].map((k) => `.${k}`).join("")}${cisto(e.getAttribute("aria-label") ?? e.textContent).slice(0, 40).replace(/^(?=.)/, " „").replace(/(?<=.)$/, "”")}`;
  [u.bezMisa, u.promijenjeni] = [u.promijenjeni, new Set()];
  u.ciljevi = u.zapis.map((z) => z.cilj);
  const zapis = u.zapis.splice(0).map((z, redni) => ({ redni, broj: u.brojevi.get(z.cilj) ?? null, opis: u.opisi(z.cilj).replace(/ „.*/, ""), odstupanja: odstupanja.flatMap((o, i) => (o && z.cilj.closest(o) ? [i] : [])), pseudo: z.pseudo, vrsta: z.vrsta, ime: z.vrsta === "animation" && kljuc && z.ime.startsWith(`${kljuc}-`) ? z.ime.slice(kljuc.length + 1) : z.ime, vrijeme: z.vrijeme, kadrovi: z.kadrovi }));
  // Vidljivo izvan svih korijena: što je bilo pri otvaranju izbor je opisa, a što se poslije pojavi nitko ne uspoređuje.
  const izvan = [];
  const vani = (e) => {
    if (PRESKOCI.has(e.tagName.toUpperCase()) || korijeni.some((k) => e.matches(k)) || preskoci.some((x) => e.matches(x))) return;
    if (korijeni.some((k) => e.querySelector(k))) { for (const d of e.children) vani(d); return; }
    const r = e.getBoundingClientRect();
    if (e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && r.width > 0 && r.height > 0) izvan.push(e); else for (const d of e.children) vani(d);
  };
  vani(document.body);
  u.vaniNaPocetku ??= new Set(izvan);
  const aktivan = document.activeElement;
  return {
    izvan: izvan.filter((e) => !u.vaniNaPocetku.has(e)).map((e) => u.opisi(e)),
    elemenata: u.elementi.length, vidljivih: u.stabla.reduce(function broji(z, n) { return n ? n.djeca.reduce(broji, z + (n.vidljiv ? 1 : 0)) : z; }, 0),
    nadjeni: u.stabla.map((s) => s !== null), zbroj: zbroj(JSON.stringify(u.stabla)), ponasanje: zbroj(ponasanje), zapis, dogadaji: u.dogadaji.splice(0),
    platno: document.querySelector("canvas,video") !== null,
    fokus: aktivan && aktivan !== document.body ? { broj: u.brojevi.get(aktivan) ?? null, opis: u.opisi(aktivan), okvir: aktivan.tagName === "IFRAME" } : null,
    oznaceno: cisto(String(getSelection())).slice(0, 200),
    pomak: `${Math.round(scrollX)} ${Math.round(scrollY)}`,
  };
}

export const stabla = () => window.__uzor.stabla;

/** Puni stilovi traženih elemenata, za parove kojima se sažetak razlikuje. */
export function stilovi(brojevi) {
  const u = window.__uzor;
  return brojevi.map((b) => {
    const o = {};
    const svojstva = u.svojstva(u.elementi[b]);
    for (const [p, c] of u.pseudo(u.elementi[b], svojstva)) {
      for (const k of svojstva) o[p ? `${p} ${k}` : k] = u.vrijednost(k, c.getPropertyValue(k));
      if (c.transform !== "none" || c.animationName !== "none") o[p ? `${p} transform-origin` : "transform-origin"] = u.ishodiste(c, "transform-origin");
    }
    return o;
  });
}

/** Element u fokusu i njegov stil, bez popisivanja cijelog zaslona (redoslijed tipkom Tab). */
export function fokusirani() {
  const u = window.__uzor;
  const e = document.activeElement;
  if (!e || e === document.body) return { broj: null, opis: "body", stil: null, okvir: false };
  const o = {};
  const svojstva = u.svojstva(e);
  for (const [p, c] of u.pseudo(e, svojstva)) for (const k of svojstva) o[p ? `${p} ${k}` : k] = u.vrijednost(k, c.getPropertyValue(k));
  return { broj: u.brojevi.get(e) ?? null, opis: u.opisi(e), stil: o, okvir: e.tagName === "IFRAME" };
}

export function animacije() {
  const nadjene = {};
  const necitljivi = [];
  /**
   * Svojstva jednog kadra poredana po imenu, jer ih sažimanje CSS-a premješta. Preglednik je već riješio ponovljeno svojstvo
   * (vrijedi zadnje); ako bi drugi redoslijed ipak dao drugu vrijednost, ostaje izvorni.
   */
  const kadar = (k) => {
    const poredano = k.style.cssText.split(/;\s*/).filter(Boolean).sort().join("; ");
    const proba = document.createElement("i").style;
    proba.cssText = poredano;
    const [prije, poslije] = [[...k.style], [...proba]];
    // `margin-left` i `margin-inline-start` isti su rub pod dva imena, pa redoslijed odlučuje.
    const isto = prije.length === poslije.length && prije.every((p) => !/(^|-)(inline|block)\b|-(start|end)-(start|end)-/.test(p) && proba.getPropertyValue(p) === k.style.getPropertyValue(p));
    return isto ? `${k.keyText} { ${poredano}; }` : k.cssText;
  };
  const hodaj = (pravila) => { for (const p of pravila) { if (p instanceof CSSKeyframesRule) nadjene[p.name] = [...p.cssRules].map((k) => kadar(k).replace(/\s+/g, " ")).join(" "); else if (p instanceof CSSImportRule) { try { hodaj(p.styleSheet.cssRules); } catch { necitljivi.push(p.href); } } else if (p.cssRules) hodaj(p.cssRules); } };
  for (const list of document.styleSheets) { try { hodaj(list.cssRules); } catch { necitljivi.push(list.href ?? "?"); } }
  return { nadjene, necitljivi };
}

/** Kontrole koje korisnik može dosegnuti u ovom trenutku, redom u dokumentu. */
export function kontrole(preskoci) {
  const u = window.__uzor;
  const NATIVNE = "a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable]:not([contenteditable=false]),audio[controls],video[controls]";
  const ULOGE = "[role=button],[role=link],[role=tab],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],[role=switch],[role=checkbox],[role=radio],[role=slider],[role=combobox],[role=treeitem],[tabindex],[onclick],[draggable=true]";
  const RADNJE = ["click", "pointerdown", "mousedown", "pointerup", "mouseup", "dblclick", "contextmenu", "keydown", "mouseenter", "mouseover", "dragstart"];
  const cisto = (t) => t.replace(/\s+/g, " ").trim();
  const oblik = (e) => (e ? `${e.tagName.toLowerCase()}.${[...e.classList].sort().join(".")}` : "");
  const modalni = [...document.querySelectorAll("dialog:modal")].at(-1);
  const brojac = new Map();
  const nadjene = [];
  u.elementi.forEach((e, broj) => {
    const slusa = RADNJE.filter((v) => u.slusa.get(e)?.has(v) || (typeof e[`on${v}`] === "function" && e !== document.body));
    const nativna = e.matches(NATIVNE);
    // Element s pokazivačem ruke bez vlastite uloge: radnju mu vjerojatno daje osluškivač na pretku.
    const ruka = !nativna && getComputedStyle(e).cursor === "pointer" && getComputedStyle(e.parentElement ?? e).cursor !== "pointer" && !e.closest("label,button,a");
    if (!nativna && !e.matches(ULOGE) && slusa.length === 0 && !ruka && e.tagName !== "LABEL") return;
    if (e.tagName === "LABEL" && !e.control) return;
    const djelovanje = [...e.attributes].filter((a) => /^(data-|aria-controls|href|name|value)/.test(a.name)).map((a) => [a.name, a.value]);
    // Element s id-om isti je i kad mu se tekst ili stanje promijeni. Vlastite klase nose stanje („tu”, „is-on”), pa ne ulaze.
    // Velik okvir koji samo sluša događaje svoje djece prepoznaje se po klasi, jer mu se tekst mijenja sa svakim od njih.
    const spremnik = !nativna && e.children.length > 0 && !e.hasAttribute("aria-label") && !e.hasAttribute("role") && e.textContent.length > 60;
    const potpis = e.id ? `${e.tagName.toLowerCase()}#${e.id}` : [e.tagName.toLowerCase(), spremnik ? oblik(e) : cisto(e.getAttribute("aria-label") ?? e.textContent).slice(0, 60), JSON.stringify(djelovanje), e.parentElement?.id ? `#${e.parentElement.id}` : oblik(e.parentElement)].join("¦");
    const redni = brojac.get(potpis) ?? 0;
    brojac.set(potpis, redni + 1);
    const r = e.getBoundingClientRect();
    const c = getComputedStyle(e);
    // Proziran klizač ili kvačica preko crteža prava je kontrola: ne vidi se, ali prima miš i tipkovnicu.
    const vidljiva = r.width > 0 && r.height > 0 && c.visibility === "visible" && c.pointerEvents !== "none" && (Number(c.opacity) > 0 || e.tagName === "INPUT");
    const izvanProzora = Boolean(e.closest("[inert]")) || Boolean(modalni && !modalni.contains(e));
    const skupina = [oblik(e), e.getAttribute("role") ?? "", e.getAttribute("type") ?? "", oblik(e.parentElement), djelovanje.map(([k, v]) => `${k}=${k.startsWith("data-") ? v.split(/[:\d]/)[0].slice(0, 20) : ""}`).join()].join("¦");
    nadjene.push({
      broj, kljuc: `${potpis}¦${redni}`, srodna: [e.tagName, cisto(e.getAttribute("aria-label") ?? e.textContent), djelovanje.map(([k]) => k).join(), e.parentElement?.id || oblik(e.parentElement)].join("¦"), skupina, opis: u.opisi(e), oznaka: e.tagName.toLowerCase(), vrsta: e.getAttribute("type") ?? "", uloga: e.getAttribute("role") ?? "", slusa,
      izuzeta: preskoci.findIndex((x) => e.closest(x)), nativna, onemogucena: e.matches(":disabled,[aria-disabled=true]"), upis: e.isContentEditable || e.tagName === "TEXTAREA" || (e.tagName === "INPUT" && ["text", "search", "email", "url", "tel", "password", "number", ""].includes(e.getAttribute("type") ?? "")),
      hvat: /resize|grab|move/.test(c.cursor), nedostupna: izvanProzora ? "iza otvorenog prozora" : vidljiva ? "" : "nije vidljiva",
    });
  });
  return nadjene;
}

/** Prijelazi pri otvaranju nastaju od naše postavljene teme i redoslijeda učitavanja, pa nisu ponašanje stranice. */
export const zaboraviPrijelaze = () => { const u = window.__uzor; u.zapis = u.zapis.filter((z) => z.vrsta !== "transition"); };

/** Tekst koji korisnik vidi ili mu ga čita pomagalo, po elementu: sadržaj, opisi i upisane vrijednosti. */
export function vidljiviTekst(korijeni) {
  const izlaz = [];
  const cisto = (t) => t.replace(/\s+/g, " ").trim();
  const obidi = (e) => {
    if (!e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).display !== "contents") return;
    const dijelovi = ["title", "aria-label", "placeholder", "alt", "aria-description", "aria-valuetext"].map((a) => e.getAttribute(a) ?? "");
    if (typeof e.value === "string") dijelovi.push(e.value);
    // Ime razdijeljeno na više elemenata u retku i dalje je jedno ime, pa se čita cijeli tekst najmanjeg bloka.
    if ([...e.childNodes].some((d) => d.nodeType === 3 && d.data.trim() !== "") || (e.children.length > 0 && e.textContent.length < 200)) dijelovi.push(e.innerText ?? e.textContent);
    const tekst = dijelovi.map(cisto).filter(Boolean).join(" ¦ ");
    if (tekst !== "") izlaz.push({ opis: `${e.tagName.toLowerCase()}${e.id ? `#${e.id}` : ""}${[...e.classList].map((k) => `.${k}`).join("")}`, tekst });
    for (const d of (e.shadowRoot ?? e).children) obidi(d);
  };
  for (const k of korijeni) { const e = document.querySelector(k); if (e) obidi(e); }
  return izlaz;
}

/** Tekst elemenata uzora koje opis navodi kao mjesto probnih podataka. */
export const tekstovi = (selektor) => [...document.querySelectorAll(selektor)].map((e) => (e.value || e.innerText || e.textContent).replace(/\s+/g, " ").trim()).filter(Boolean);

/** Elementi koji se mogu klizati. */
export const pomicni = () => window.__uzor.pomicni.map((e) => ({ broj: window.__uzor.brojevi.get(e), opis: window.__uzor.opisi(e).replace(/ „.*/, "") }));

/** Skripte stranice: umetnute kao tekst, ostale kao adresa. */
export const skripte = () => [...document.scripts].map((s) => (s.src ? { adresa: s.src } : { tekst: s.textContent }));

/** Pomiče element u vidno polje i vraća točku u njemu (udio širine i visine) koju ništa ne prekriva. */
export function tocka(e, samo = false) {
  const probaj = () => {
    const r = e.getClientRects()[0] ?? e.getBoundingClientRect();
    const o = e.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.2], [0.5, 0.8], [0.08, 0.5], [0.5, 0.05], [0.02, 0.02], [0.98, 0.98]]) {
      const [x, y] = [r.x + r.width * fx, r.y + r.height * fy];
      const pod = e.getRootNode().elementFromPoint(x, y);
      if (pod && (pod === e || (!samo && e.contains(pod)) || (e.tagName === "LABEL" && pod === e.control))) return { x: x - o.x, y: y - o.y };
    }
    return null;
  };
  const r = e.getBoundingClientRect();
  if (r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth) { const t = probaj(); if (t) return t; }
  // Crta u crtežu ispunjava malo svojeg okvira, pa se traži točka na njoj samoj.
  const naCrti = () => {
    if (!(e instanceof SVGGeometryElement)) return null;
    const [m, o] = [e.getScreenCTM(), e.getBoundingClientRect()];
    try { for (const dio of [0.5, 0.25, 0.75, 0.1, 0.9]) { const t = e.getPointAtLength(e.getTotalLength() * dio).matrixTransform(m); if (e.getRootNode().elementFromPoint(t.x, t.y) === e) return { x: t.x - o.x, y: t.y - o.y }; } } catch { /* oblik bez duljine */ }
    return null;
  };
  for (const blok of ["nearest", "center", "start", "end"]) { window.__uzor.pomakni.call(e, { block: blok, inline: "nearest", behavior: "instant" }); const t = probaj() ?? naCrti(); if (t) return t; }
  return null;
}
