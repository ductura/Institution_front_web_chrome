// Prototip u jednoj datoteci: umetnuti stil, skripte i data: datoteke postaju zasebne datoteke.
// Sadržaj ostaje isti znak po znak; mijenja se samo odakle ga stranica učitava, jer CSP umetnuto ne pušta.
import { createHash } from "node:crypto";
import { posix } from "node:path";

import { blokovi, tijeloStranice, zamijeniBlokove } from "./html.mjs";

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

  let brojSkripti = 0, brojStilova = 0;
  const izlaz = zamijeniBlokove(tekst, ({ vrsta: blok, sve, atributi, imena, skripta, tijelo }) => {
    if (blok === "script") {
      if (skripta !== "kod" || tijelo.trim() === "") return sve;
      if (imena.includes("defer") || imena.includes("async")) throw new Error(`${rel}: umetnuta skripta s defer ili async promijenila bi redoslijed; izdvoji je izmjenom`);
      const ime = `${osnova}.skripta-${brojSkripti += 1}.js`;
      nove.set(ime, Buffer.from(bezData(tijelo)));
      opis.push(`<script> -> ${ime}`);
      return `<script${atributi} src="${ime}"></script>`;
    }
    if (blok === "style") {
      const ime = `${osnova}.stil-${brojStilova += 1}.css`;
      nove.set(ime, Buffer.from(bezData(tijelo)));
      opis.push(`<style> -> ${ime}`);
      return `<link rel="stylesheet"${atributi} href="${ime}">`;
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
  const m = tijeloStranice(html);
  if (m === null) throw new Error("stranica nema <body>");
  const iza = zamijeniBlokove(html.slice(m.kraj), (b) => (b.vrsta === "style" ? undefined : "")).replace(/<\/(?:body|html)\s*>/gi, "").trim();
  if (iza !== "") throw new Error(`iza </body> ima sadržaja koji bi nestao: ${iza.slice(0, 80)}`);
  let tijelo = "", od = m.od;
  for (const b of blokovi(html)) {
    if (b.vrsta !== "script" || b.od < m.od || b.kraj > m.kraj) continue;
    tijelo += html.slice(od, b.od).replace(/[ \t]+$/, "");
    od = html[b.kraj] === "\n" ? b.kraj + 1 : b.kraj;
  }
  tijelo = `${(tijelo + html.slice(od, m.kraj)).trim()}\n`;
  if (blokovi(`<body>${tijelo}</body>`).some((b) => b.vrsta === "script")) throw new Error("u tijelu stranice je ostala skripta");
  return tijelo;
}
