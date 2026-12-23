// HTML datoteka prototipa kako je čita preglednik (parse5 slijedi HTML normu), uz mjesto svakog dijela u izvornom tekstu.
import { parse } from "parse5";

function* cvorovi(cvor) {
  yield cvor;
  for (const d of cvor.childNodes ?? []) yield* cvorovi(d);
  if (cvor.content) yield* cvorovi(cvor.content);
}
const procitaj = (html) => cvorovi(parse(html, { sourceCodeLocationInfo: true }));

/**
 * Komentari, <script> i <style> po redu u tekstu. Nezatvoren blok je greška, ne prazan blok. Tekst koji samo nalikuje na njih (u atributu, <textarea>, <title>) nije blok.
 * @param {string} html
 * @returns {{ vrsta: "komentar" | "script" | "style", od: number, kraj: number, sve: string, glava: string, atributi: string, tijelo: string }[]}
 */
export function blokovi(html) {
  const nadjeni = [];
  for (const c of procitaj(html)) {
    const m = c.sourceCodeLocation, vrsta = c.nodeName === "#comment" ? "komentar" : c.nodeName;
    if (!m || !["komentar", "script", "style"].includes(vrsta)) continue;
    const od = m.startOffset, kraj = m.endOffset, sve = html.slice(od, kraj);
    if (vrsta === "komentar") { nadjeni.push({ vrsta, od, kraj, sve, glava: "", atributi: "", tijelo: c.data }); continue; }
    if (!m.endTag && !html.slice(od, m.startTag?.endOffset ?? kraj).endsWith("/>")) throw new Error(`<${vrsta}> nije zatvoren (znak ${od}); preglednik ostatak stranice čita kao njegov tekst`);
    const glava = html.slice(od, m.startTag?.endOffset ?? kraj);
    nadjeni.push({ vrsta, od, kraj, sve, glava, atributi: glava.slice(1 + vrsta.length, glava.endsWith(">") ? -1 : undefined), tijelo: html.slice(od + glava.length, m.endTag?.startOffset ?? kraj) });
  }
  nadjeni.sort((a, b) => a.od - b.od);
  return nadjeni.filter((b, i) => !nadjeni.slice(0, i).some((v) => b.od < v.kraj));
}

/** Svi elementi s atributima, i oni u <template>. */
export function elementi(html) {
  return [...procitaj(html)].filter((c) => c.attrs && c.sourceCodeLocation).map((c) => ({ ime: c.tagName, atributi: c.attrs.map((a) => [a.name, a.value]) }));
}

/** Granice sadržaja <body>; null kad ga stranica ne piše sama. */
export function tijeloStranice(html) {
  for (const c of procitaj(html)) {
    const m = c.nodeName === "body" ? c.sourceCodeLocation : null;
    if (m?.startTag) return { od: m.startTag.endOffset, kraj: m.endTag?.startOffset ?? html.length };
  }
  return null;
}

/** Zamijeni blokove; `f` vraća novi tekst, a undefined ostavlja blok kakav jest. */
export function zamijeniBlokove(html, f) {
  let izlaz = "", od = 0;
  for (const b of blokovi(html)) {
    izlaz += html.slice(od, b.od) + (f(b) ?? b.sve);
    od = b.kraj;
  }
  return izlaz + html.slice(od);
}
