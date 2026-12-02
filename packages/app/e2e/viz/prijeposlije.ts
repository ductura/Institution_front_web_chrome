// WEB-PR-SNIMKE: what the before/after pass shares between its parts (the shots, slozi.ts, the page).
// No browser and no dependency, so node --test reads this file directly.

export const SIRINE = [390, 1280] as const;
export const TEME_PP = ["light", "dark"] as const;
export const STRANE = ["prije", "poslije"] as const;
export type Strana = (typeof STRANE)[number];
export type TemaPP = (typeof TEME_PP)[number];

/** Path of a shot below the folder of the pass: <out>/<strana>/<slug>/<tema>-<px>.png. */
export const mapaSnimki = (out: string, strana: Strana, slug: string, tema: TemaPP, sirina: number) =>
  `${out}/${strana}/${slug}/${tema}-${sirina}.png`;

export type Mjerenje = { readonly tema: TemaPP; readonly sirina: number; readonly prije: boolean; readonly poslije: boolean; readonly posto: number | null };
export type Stavka = { readonly name: string; readonly slug: string; readonly novo: boolean; readonly mjerenja: readonly Mjerenje[] };
export type Meta = { readonly baza: string; readonly grana: string; readonly razlog: string; readonly datoteke: readonly string[]; readonly vrijeme: string };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** One page: per screen, per theme and width, the base shot, the branch shot and the diff, with the share of differing pixels. */
export function stranicaHtml(stavke: readonly Stavka[], meta: Meta): string {
  const promijenjeni = stavke.filter((s) => s.mjerenja.some((m) => (m.posto ?? 0) > 0) || s.novo).length;
  const slika = (ima: boolean, putanja: string) => (ima ? `<a href="${putanja}"><img src="${putanja}" loading="lazy" alt=""></a>` : `<p class="none">nema</p>`);
  const odjeljci = stavke.map((s) => `
<section id="${esc(s.slug)}"><h2>${esc(s.name)}${s.novo ? " <b>novi ekran</b>" : ""}</h2>
${TEME_PP.flatMap((tema) => SIRINE.map((w) => {
    const m = s.mjerenja.find((x) => x.tema === tema && x.sirina === w);
    const p = m?.posto;
    const naslov = `${tema} · ${w} px${p === null || p === undefined ? "" : `<br><span class="num${p > 0 ? " ima" : ""}">${p.toFixed(1)} %</span>`}`;
    const f = `${s.slug}/${tema}-${w}`;
    return `<div class="row"><h3>${naslov}</h3><figure><figcaption>prije (${esc(meta.baza)})</figcaption>${slika(m?.prije ?? false, `prije/${f}.png`)}</figure><figure><figcaption>poslije (${esc(meta.grana)})</figcaption>${slika(m?.poslije ?? false, `poslije/${f}.png`)}</figure><figure><figcaption>razlika (crveno)</figcaption>${slika(m?.posto !== null && m?.posto !== undefined, `razlika/${f}.png`)}</figure></div>`;
  })).join("")}
</section>`).join("");
  const sazetak = stavke.map((s) => {
    const najvise = Math.max(0, ...s.mjerenja.map((m) => m.posto ?? 0));
    return `<tr><td><a href="#${esc(s.slug)}">${esc(s.name)}</a></td><td class="num">${s.novo ? "novi ekran" : `${najvise.toFixed(1)} %`}</td></tr>`;
  }).join("");
  return `<!doctype html><html lang="hr"><meta charset="utf-8"><title>Prije i poslije · Ductura</title>
<style>body{font:14px system-ui;margin:16px;background:#f4f4f2;color:#222}h2{margin:32px 0 8px}h2 b{color:#a33;font-size:12px}
.row{display:grid;grid-template-columns:6rem 1fr 1fr 1fr;gap:12px;align-items:start;margin:8px 0}figure{margin:0}figcaption{color:#777;font-size:12px}
img{width:100%;border:1px solid #ccc;background:#fff}.none{color:#999}table{border-collapse:collapse;background:#fff}
td,th{border:1px solid #ddd;padding:4px 8px;text-align:left}.num{font-variant-numeric:tabular-nums;text-align:right}.ima{color:#a33}</style>
<h1>Prije i poslije</h1>
<p>${esc(meta.vrijeme)} · ${SIRINE.join(" i ")} px · svijetla i tamna tema · razlika = udio piksela koji se razlikuju. Odabir: ${esc(meta.razlog)}.</p>
<details><summary>${meta.datoteke.length} promijenjenih datoteka koje su odredile ekrane</summary><ul>${meta.datoteke.map((d) => `<li><code>${esc(d)}</code></li>`).join("")}</ul></details>
<p><b>${stavke.length}</b> ekrana, ${promijenjeni} s vidljivom razlikom.</p>
<table><tr><th>ekran</th><th>najveća razlika</th></tr>${sazetak}</table>${odjeljci}</html>`;
}
