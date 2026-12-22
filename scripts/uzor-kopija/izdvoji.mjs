// Prototip u jednoj datoteci: umetnuti stil, skripte i data: datoteke postaju zasebne datoteke.
// Sadržaj ostaje isti znak po znak; mijenja se samo odakle ga stranica učitava, jer CSP umetnuto ne pušta.
import { createHash } from "node:crypto";
import { posix } from "node:path";

const NASTAVAK = {
  "font/woff2": "woff2", "font/woff": "woff", "application/font-woff2": "woff2", "image/svg+xml": "svg", "image/png": "png",
  "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
};
const DATA = String.raw`data:([\w.+-]+\/[\w.+-]+)(?:;[\w-]+=[\w.+-]+)*;base64,([A-Za-z0-9+/=]+)`;

/**
 * @param {string} rel putanja izvornika (.html, .css ili .js)
 * @param {string} tekst
 * @returns {{ tekst: string, nove: { rel: string, bajtovi: Buffer }[], opis: string[] }}
 */
export function izdvoji(rel, tekst) {
  const osnova = posix.basename(rel, posix.extname(rel));
  const pokraj = (ime) => posix.join(posix.dirname(rel), ime);
  const nove = new Map(), opis = [];

  // data: samo kad je cijela vrijednost: url(…) u CSS-u ili cijeli niz pod navodnicima.
  const bezData = (t) => t.replace(new RegExp(String.raw`(url\(\s*|["'\x60])${DATA}(?=\s*\)|["'\x60])`, "g"), (sve, ispred, vrsta, sadrzaj) => {
    const nastavak = NASTAVAK[vrsta];
    if (!nastavak) return sve;
    const bajtovi = Buffer.from(sadrzaj, "base64");
    const ime = `${osnova}.${createHash("sha256").update(bajtovi).digest("hex").slice(0, 8)}.${nastavak}`;
    if (!nove.has(ime)) opis.push(`data:${vrsta} -> ${ime} (${bajtovi.length} B)`);
    nove.set(ime, bajtovi);
    return ispred + ime;
  });

  if (posix.extname(rel) !== ".html") return { tekst: bezData(tekst), nove: popis(), opis };

  let skripta = 0, stil = 0;
  const izlaz = tekst.replace(/<!--[\s\S]*?-->|<script\b([^>]*)>([\s\S]*?)<\/script>|<style\b([^>]*)>([\s\S]*?)<\/style>/gi, (sve, uSkripti, js, uStilu, css) => {
    if (js !== undefined) {
      const vrsta = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(uSkripti)?.[1];
      if (/\bsrc\s*=/i.test(uSkripti) || js.trim() === "" || (vrsta && !/^(?:module|(?:text|application)\/javascript)$/i.test(vrsta))) return sve;
      if (/\b(?:defer|async)\b/i.test(uSkripti)) throw new Error(`${rel}: umetnuta skripta s defer ili async promijenila bi redoslijed; izdvoji je izmjenom`);
      const ime = `${osnova}.skripta-${skripta += 1}.js`;
      nove.set(ime, Buffer.from(bezData(js)));
      opis.push(`<script> -> ${ime}`);
      return `<script${uSkripti} src="${ime}"></script>`;
    }
    if (css !== undefined) {
      const ime = `${osnova}.stil-${stil += 1}.css`;
      nove.set(ime, Buffer.from(bezData(css)));
      opis.push(`<style> -> ${ime}`);
      return `<link rel="stylesheet"${uStilu} href="${ime}">`;
    }
    return sve;
  });
  return { tekst: bezData(izlaz), nove: popis(), opis };

  function popis() { return [...nove].map(([ime, bajtovi]) => ({ rel: pokraj(ime), bajtovi })); }
}

/** Ima li datoteka nešto što izdvajanje rješava. */
export const zaIzdvojiti = (rel, tekst) => {
  try { return izdvoji(rel, tekst).nove.length > 0; } catch { return true; }
};

/** Sadržaj <body> bez skripti: oznake koje aplikacija stavlja u svoj element. */
export function samoTijelo(html) {
  const m = /<body\b[^>]*>([\s\S]*)<\/body\s*>/i.exec(html);
  if (!m) throw new Error("stranica nema <body>");
  return `${m[1].replace(/[ \t]*<script\b[^>]*>[\s\S]*?<\/script>\n?/gi, "").trim()}\n`;
}
