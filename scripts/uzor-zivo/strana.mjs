// Funkcije koje se izvode u stranici (page.evaluate): vidljivo stanje, raspored, kontrole i učinak klika.

/** Tekst zaslona, oznake učitavanja, upozorenja i dugmad. */
export function stanje(opseg) {
  const vidljiv = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getBoundingClientRect().width > 0;
  const korijen = [...document.querySelectorAll(opseg)].find(vidljiv);
  const sloj = [...document.querySelectorAll('dialog[open],[role="dialog"],[role="alertdialog"],[role="alert"],[role="status"]')]
    .filter((d) => vidljiv(d) && !korijen?.contains(d) && !d.parentElement.closest('dialog[open],[role="dialog"]'));
  const dijelovi = [korijen, ...sloj].filter(Boolean);
  const svi = (s) => dijelovi.flatMap((d) => [...(d.matches(s) ? [d] : []), ...d.querySelectorAll(s)]).filter(vidljiv);
  const ime = (e) => (e.getAttribute("aria-label") || e.innerText || "").trim();
  const poruke = svi("p,span,div,[role=status]").filter((e) => /^\s*(učitava|dohvaća|priprema|otvara)/iu.test(e.innerText) && e.innerText.length < 120).map((e) => e.innerText.trim());
  return {
    ima: korijen !== undefined,
    tekst: dijelovi.map((d) => d.innerText).join("\n"),
    ucitava: [...new Set([...poruke, ...svi('[aria-busy="true"],[role="progressbar"]:not([aria-valuenow])').map((e) => ime(e).split("\n")[0].slice(0, 80) || `(bez teksta) <${e.tagName.toLowerCase()}>`)])],
    porukaUcitavanja: poruke.length > 0 || svi('[role="progressbar"],[aria-busy="true"]').some((e) => ime(e) !== ""),
    upozorenja: svi('[role="alert"]').map(ime).filter(Boolean),
    gumbi: svi('button:not(:disabled),a[href],[role="button"]').map(ime),
    vrijednosti: svi("input,textarea,[contenteditable=true]").map((e) => e.value ?? e.innerText),
  };
}

/** Vodoravno prelijevanje stranice i odrezan tekst. Sadržaj u području koje se pomiče (npr. široka tablica) nije nalaz, osim kad je to područje cijeli zaslon ili dijalog. */
export function raspored(opseg) {
  const nalazi = new Map();
  const naziv = (e) => { const t = (e.textContent || e.getAttribute("aria-label") || "").trim().replace(/\s+/g, " "); return `<${e.tagName.toLowerCase()}> „${t.slice(0, 60)}${t.length > 60 ? "…" : ""}”`; };
  const sirina = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth - sirina > 1) nalazi.set("stranica", "stranica se vodoravno pomiče");
  const hod = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = hod.nextNode(); n; n = hod.nextNode()) {
    const e = n.parentElement;
    if (!n.data.trim() || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || e.closest("[aria-hidden=true],[inert],script,style,svg,option")) continue;
    const raspon = document.createRange(); raspon.selectNodeContents(n);
    const r = raspon.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    let izvan = r.right > sirina + 1 && r.left < sirina ? "izlazi preko desnog ruba zaslona" : null;
    for (let a = e; a && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a), b = a.getBoundingClientRect();
      if (s.display === "contents") continue;
      if (b.width <= 2 || b.height <= 2 || (s.clipPath !== "none" && s.position === "absolute")) { izvan = null; break; } // samo za čitače ekrana
      if (/auto|scroll/.test(s.overflowX)) {
        const cijeli = a.matches(`dialog,[role="dialog"],${opseg}`) || a.querySelector(opseg) !== null;
        izvan = cijeli && r.right > b.right + 1 && a.scrollWidth > a.clientWidth + 1 ? "širi je od zaslona, pa se cijeli zaslon vodoravno pomiče" : null;
        break;
      }
      const kraceno = s.textOverflow === "ellipsis" || s.webkitLineClamp !== "none";
      if (/hidden|clip/.test(s.overflowX) && r.right > b.right + 2) {
        izvan = kraceno ? (e.closest("[title],[aria-label]") ? null : "skraćen je trotočkom, a pun tekst nije nigdje dostupan") : "vodoravno je odrezan"; break;
      }
      if (/hidden|clip/.test(s.overflowY) && !kraceno && r.bottom > b.bottom + Math.max(4, parseFloat(s.fontSize) * 0.35) && r.top < b.bottom) { izvan = "odozdo je odrezan"; break; }
      if (s.position === "fixed") break;
    }
    if (izvan) nalazi.set(e, `${naziv(e)} ${izvan}`);
  }
  return [...new Set(nalazi.values())].slice(0, 12);
}

const KONTROLE = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[contenteditable=true],[role="button"],[role="switch"],[role="tab"],[role="checkbox"],[role="radio"],[role="menuitem"],[role="option"],[role="link"],[onclick]';

/** Vidljive kontrole u opsegu i otvorenim dijalozima, uvijek istim redom. @param {string[]} ulaz opseg i izbor kontrola */
export function kontrole(ulaz) {
  const [opseg, izbor] = ulaz;
  const vidljiv = (e) => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest("[inert]"); };
  const modal = [...document.querySelectorAll('dialog[open],[aria-modal="true"]')].filter(vidljiv).at(-1);
  const korijeni = modal ? [modal] : [...document.querySelectorAll(opseg)].filter(vidljiv).slice(0, 1);
  const svi = korijeni.flatMap((k) => [...k.querySelectorAll(izbor)]).filter(vidljiv);
  window.__uzorKontrole = svi;
  const brojevi = new Map();
  return svi.map((e, i) => {
    const vrsta = e.type === "checkbox" ? "checkbox" : e.type === "radio" ? "radio" : e.matches("textarea,input:not([type=button]):not([type=submit]):not([type=file]):not([type=range]):not([type=color]),[contenteditable=true]") ? "polje"
      : e.tagName === "SELECT" ? "izbor" : e.tagName === "A" ? "poveznica" : "gumb";
    const uloga = e.getAttribute("role") ?? { checkbox: "checkbox", radio: "radio", polje: "textbox", izbor: "combobox", poveznica: "link", gumb: "button" }[vrsta];
    const oznaka = e.getAttribute("aria-labelledby")?.split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    const ime = (e.getAttribute("aria-label") || oznaka || e.labels?.[0]?.textContent || e.innerText || e.title || e.placeholder || "(bez imena)").trim().replace(/\s+/g, " ").slice(0, 80);
    const kljuc = `${uloga}:${ime}`;
    brojevi.set(kljuc, (brojevi.get(kljuc) ?? 0) + 1);
    return {
      i, vrsta, kljuc: brojevi.get(kljuc) > 1 ? `${kljuc} [${brojevi.get(kljuc)}]` : kljuc,
      onemogucena: e.matches(":disabled,[aria-disabled=true]") || e.readOnly === true,
      odabrana: e.checked === true && vrsta === "radio" || e.matches('[aria-pressed="true"],[aria-selected="true"],[aria-current]:not([aria-current="false"]),[role="radio"][aria-checked="true"]'),
      href: vrsta === "poveznica" ? e.getAttribute("href") : null,
    };
  });
}
kontrole.izbor = KONTROLE;

/** Počinje bilježiti učinke; ono što se mijenja samo od sebe ili od samog fokusa ne broji se. */
export function pocniUcinak(i) {
  const e = window.__uzorKontrole[i];
  const u = window.__uzorUcinak = { popis: new Set(), sum: new Set(), mjeri: false, e, fokus: null };
  const dodaj = (x, kljuc = x) => { if (u.mjeri) { if (!u.sum.has(kljuc)) u.popis.add(x); } else u.sum.add(kljuc); };
  new MutationObserver((l) => l.forEach((m) => {
    const svoj = e.contains(m.target);
    if (m.type === "attributes" && (/^(data-(focus|hover|active|press)|tabindex$)/.test(m.attributeName) || (svoj && m.attributeName === "style"))) return;
    if (m.type === "attributes" && m.target.getAttribute(m.attributeName) === m.oldValue) return;
    dodaj("promjena na stranici", m.target);
  })).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true });
  document.addEventListener("invalid", () => dodaj("poruka obrasca"), true);
  document.addEventListener("scroll", () => dodaj("pomicanje"), true);
  const omotaj = (o, ime, opis) => { const staro = o?.[ime]; if (typeof staro === "function") o[ime] = function (...a) { dodaj(opis); return opis === "ispis" ? undefined : staro.apply(this, a); }; };
  omotaj(Storage.prototype, "setItem", "zapis u pregledniku");
  omotaj(navigator.clipboard, "writeText", "međuspremnik"); omotaj(navigator.clipboard, "write", "međuspremnik");
  omotaj(window, "print", "ispis");
}
export function mjeriUcinak() { const u = window.__uzorUcinak; u.mjeri = true; u.fokus = document.activeElement; u.provjereno = u.e.checked; }
export function ucinak() {
  const u = window.__uzorUcinak;
  if (u === undefined) return ["nova stranica"];
  const a = document.activeElement;
  if (u.popis.size === 0 && a !== u.fokus && a !== document.body && a !== u.e && !a.contains(u.e)) u.popis.add("fokus");
  if (u.popis.size === 0 && u.e.checked !== u.provjereno) u.popis.add("samo vlastita kvačica");
  return [...u.popis];
}
