// Funkcije koje se izvode u pregledniku. Svaka mora biti samostalna: Playwright je šalje kao tekst.

/** Dovršava prijelaze, a beskonačne animacije vraća na početak, da se mjeri mirno stanje. */
export async function smiri() {
  await document.fonts.ready;
  const kraj = performance.now() + 4000;
  for (;;) {
    let ceka = false;
    for (const a of document.getAnimations()) {
      const beskonacna = a.effect?.getComputedTiming().endTime === Infinity;
      if (beskonacna) { a.pause(); a.currentTime = 0; } else if (a.playState === "running") { a.finish(); ceka = true; }
    }
    await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); });
    if (!ceka || performance.now() > kraj) return;
  }
}

/**
 * Popis elemenata ispod korijena sa sažetkom stila. Puni stilovi traže se tek za parove koji se razlikuju,
 * jer svi zajedno zauzimaju više od gigabajta.
 */
export function popisi({ korijen, ostali, omotaci, odstupanja, nazivi, kljuc }) {
  const glavni = document.querySelector(korijen);
  if (!glavni) return null;
  const PRESKOCI = new Set(["SCRIPT", "STYLE", "TEMPLATE", "LINK", "META", "NOSCRIPT"]);
  // Kutija se uspoređuje zasebno; logička svojstva ponavljaju fizička.
  const KUTIJA = /^(width|height|top|right|bottom|left|perspective-origin|transform-origin)$|(^|-)(block|inline)(-|$)/;
  const ATRIBUTI = ["aria-label", "aria-pressed", "aria-expanded", "aria-selected", "aria-current", "aria-checked", "role", "title", "placeholder", "alt", "disabled", "hidden", "open", "viewBox", "points"];
  const elementi = (window.__uzorElementi = window.__uzorElementi ?? []);
  const stil = (window.__uzorStil = (e) => {
    const o = {};
    const pseudo = ["", "::before", "::after", ...(e.tagName === "DIALOG" && e.open ? ["::backdrop"] : []), ...(e.tagName === "INPUT" || e.tagName === "TEXTAREA" ? ["::placeholder"] : [])];
    for (const p of pseudo) {
      const c = getComputedStyle(e, p || null);
      if ((p === "::before" || p === "::after") && (c.content === "none" || c.content === "normal")) continue;
      for (const k of c) {
        if (k.startsWith("--") || KUTIJA.test(k)) continue;
        let v = c.getPropertyValue(k);
        for (const [nase, uzorovo] of Object.entries(nazivi)) v = v.replaceAll(nase, uzorovo);
        if (kljuc && k === "animation-name") v = v.replaceAll(new RegExp(`(^|, )${kljuc}-`, "g"), "$1");
        o[p ? `${p} ${k}` : k] = v;
      }
    }
    return o;
  });
  const zbroj = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return `${h}:${t.length}`; };
  const cisto = (t) => t.replace(/\s+/g, " ").trim();
  const obidi = (e, rx, ry) => {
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
    uzmi(e);
    const s = stil(e);
    const broj = elementi.push(e) - 1;
    const atributi = {};
    for (const a of ATRIBUTI) if (e.hasAttribute(a)) atributi[a] = cisto(e.getAttribute(a));
    if ("value" in e && typeof e.value === "string" && e.tagName !== "BUTTON" && e.tagName !== "LI") atributi.value = e.value;
    const n = {
      broj, oznaka: e.tagName.toLowerCase(), id: e.id, klase: [...e.classList], tekst: cisto(tekst), ime: e.getAttribute("aria-label") ?? "", atributi,
      kutija: [r.x - rx, r.y - ry, r.width, r.height].map((v) => Math.round(v * 10) / 10),
      sazetak: zbroj(JSON.stringify(Object.keys(s).sort().map((k) => [k, s[k]]))),
      odstupanja: odstupanja.flatMap((o, i) => (o && (e.matches(o) || e.closest(o)) ? [i] : [])),
      djeca: djeca.map((d) => obidi(d, r.x, r.y)),
    };
    n.potpis = zbroj(JSON.stringify([n.oznaka, n.id, n.klase, n.tekst, n.ime, n.djeca.map((d) => d.potpis)]));
    return n;
  };
  return obidi(glavni, 0, 0);
}

export const stilovi = (brojevi) => brojevi.map((b) => window.__uzorStil(window.__uzorElementi[b]));

export function animacije() {
  const nadjene = {};
  const hodaj = (pravila) => { for (const p of pravila) { if (p instanceof CSSKeyframesRule) nadjene[p.name] = [...p.cssRules].map((k) => k.cssText.replace(/\s+/g, " ")).join(" "); else if (p.cssRules) hodaj(p.cssRules); } };
  for (const list of document.styleSheets) { try { hodaj(list.cssRules); } catch { /* list s drugog izvora nije čitljiv */ } }
  return nadjene;
}
