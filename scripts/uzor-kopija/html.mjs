// HTML datoteka prototipa kako je čita preglednik (parse5 slijedi HTML normu), uz mjesto svakog dijela u izvornom tekstu.
import { parse } from "parse5";

function* cvorovi(cvor) {
  yield cvor;
  for (const d of cvor.childNodes ?? []) yield* cvorovi(d);
  if (cvor.content) yield* cvorovi(cvor.content);
}
const procitaj = (html) => cvorovi(parse(html, { sourceCodeLocationInfo: true }));

const JS = /^(?:|module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/;
const PODACI = /^(?:application\/(?:[\w.-]+\+)?json|importmap|speculationrules|text\/(?:template|html|plain|x-[\w.-]+))$/;
const SVG = "http://www.w3.org/2000/svg";
/**
 * Što je <script> po pročitanim atributima: "vanjska" (src u HTML-u, href u SVG-u; obrnuto nema učinka), "kod", "podaci", ili "nepoznato" kad vrsta nije na popisu.
 * Nepoznato se analizira kao kod, a ne preskače.
 */
function vrstaSkripte(atributi, prostor) {
  if (atributi.some((a) => a.name === (prostor === SVG ? "href" : "src"))) return "vanjska";
  const tip = (atributi.find((a) => a.name === "type")?.value ?? "").trim().toLowerCase();
  return JS.test(tip) ? "kod" : PODACI.test(tip) ? "podaci" : "nepoznato";
}

/**
 * Komentari, <script> i <style> po redu u tekstu. Nezatvoren blok je greška, ne prazan blok. Tekst koji samo nalikuje na njih (u atributu, <textarea>, <title>) nije blok.
 * @param {string} html
 * @returns {{ vrsta: "komentar" | "script" | "style", od: number, kraj: number, sve: string, glava: string, atributi: string, tijelo: string, skripta?: "vanjska" | "kod" | "podaci" | "nepoznato", imena: string[] }[]}
 */
export function blokovi(html) {
  const nadjeni = [];
  for (const c of procitaj(html)) {
    const m = c.sourceCodeLocation, vrsta = c.nodeName === "#comment" ? "komentar" : c.nodeName;
    if (!m || !["komentar", "script", "style"].includes(vrsta)) continue;
    const od = m.startOffset, kraj = m.endOffset, sve = html.slice(od, kraj);
    if (vrsta === "komentar") { nadjeni.push({ vrsta, od, kraj, sve, glava: "", atributi: "", tijelo: c.data, imena: [] }); continue; }
    if (!m.endTag && !html.slice(od, m.startTag?.endOffset ?? kraj).endsWith("/>")) throw new Error(`<${vrsta}> nije zatvoren (znak ${od}); preglednik ostatak stranice čita kao njegov tekst`);
    const glava = html.slice(od, m.startTag?.endOffset ?? kraj);
    nadjeni.push({ vrsta, od, kraj, sve, glava, atributi: glava.slice(1 + vrsta.length, glava.endsWith(">") ? -1 : undefined), tijelo: html.slice(od + glava.length, m.endTag?.startOffset ?? kraj), imena: c.attrs.map((a) => a.name), ...(vrsta === "script" ? { skripta: vrstaSkripte(c.attrs, c.namespaceURI) } : {}) });
  }
  nadjeni.sort((a, b) => a.od - b.od);
  const vanjski = [];
  for (const b of nadjeni) {
    if (b.od >= (vanjski.at(-1)?.kraj ?? 0)) vanjski.push(b);
    // U SVG-u <style> i <script> mogu imati oznake u sebi; skripta u njima ne smije nestati s popisa.
    else if (b.vrsta !== "komentar") throw new Error(`<${b.vrsta}> je unutar <${vanjski.at(-1).vrsta}> (znak ${b.od}); razdvoji ih u uzoru`);
  }
  return vanjski;
}

/** Svi elementi s atributima, i oni u <template>; `mjesta` je početak svakog atributa u tekstu, istim redom. */
export function elementi(html) {
  return [...procitaj(html)].filter((c) => c.attrs && c.sourceCodeLocation).map((c) => ({ ime: c.tagName, atributi: c.attrs.map((a) => [a.name, a.value]), mjesta: c.attrs.map((a) => c.sourceCodeLocation.attrs?.[a.prefix ? `${a.prefix}:${a.name}` : a.name]?.startOffset ?? c.sourceCodeLocation.startOffset) }));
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
