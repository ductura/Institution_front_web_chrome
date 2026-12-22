import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { spari } from "./stablo.mjs";
import { pokreniPreglednik, provjeriOpis, usporedi } from "./usporedi.mjs";

const STRANICA = `<!doctype html><html lang="hr"><head><style>
:root{--ink:#111}:root[data-theme=dark]{--ink:#eee}
body{margin:0;color:var(--ink);font:16px/1.5 sans-serif}
.traka{display:flex;gap:8px;padding:12px}
.traka button{padding:4px 10px;border:1px solid;transition:opacity .2s}
.traka button:hover{opacity:.6}
.znak{animation:ulaz .3s ease both}
@keyframes ulaz{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.znak{animation:none}}
@media(max-width:500px){.traka{padding:4px}}
</style></head><body><div class="traka"><button id="a">Prvi</button><button id="b">Drugi</button><button id="c">Treći</button></div>
<p class="znak">Tekst <b>rada</b></p><dialog id="d"><p>Prozor</p></dialog>
<script>document.querySelector("#a").onclick=()=>document.querySelector("#d").showModal()</script></body></html>`;

let mapa;
let preglednik;
before(async () => { mapa = mkdtempSync(join(tmpdir(), "usporedba-")); preglednik = await pokreniPreglednik(); });
after(async () => { await preglednik?.close(); rmSync(mapa, { recursive: true, force: true }); });

const stanja = [{ ime: "početno" }, { ime: "miš", koraci: [["mis", "#b"]] }, { ime: "prozor", koraci: [["klik", "#a"]] }, { ime: "Esc", koraci: [["klik", "#a"], ["tipka", "Escape"]] }];
async function prema(promijeni, dodatno = {}) {
  const [uzor, nas] = [join(mapa, "uzor.html"), join(mapa, "nas.html")];
  const nase = promijeni(STRANICA);
  writeFileSync(uzor, STRANICA);
  writeFileSync(nas, nase);
  return usporedi({ uzor: { adresa: uzor }, nas: { adresa: nas }, sirine: [1050, 400], stanja, ...dodatno }, { preglednik });
}
const jedan = (r, uzorak) => { assert.equal(r.broj, 1, r.redci.join("\n")); assert.match(r.redci[0], uzorak); };

test("the original against itself has no differences in any state", async () => {
  const r = await prema((t) => t);
  assert.deepEqual(r.redci, []);
  assert.ok(r.parova > 100);
});

test("a changed colour is one line, not one line per descendant", async () => {
  jedan(await prema((t) => t.replace("--ink:#111", "--ink:#222")), /color: rgb\(17, 17, 17\) → rgb\(34, 34, 34\)/);
});

test("a changed spacing is reported with the elements it moves", async () => {
  const r = await prema((t) => t.replace("gap:8px", "gap:12px"));
  assert.ok(r.redci.some((x) => /gap: 8px → 12px/.test(x)), r.redci.join("\n"));
  assert.ok(r.redci.some((x) => x.startsWith("polozaj") && x.includes("button#b")), r.redci.join("\n"));
});

test("animation duration, keyframes, transition and hover are compared", async () => {
  jedan(await prema((t) => t.replace("ulaz .3s", "ulaz .4s")), /animation-duration: 0\.3s → 0\.4s/);
  jedan(await prema((t) => t.replace("from{opacity:0}", "from{opacity:.2}")), /@keyframes ulaz/);
  jedan(await prema((t) => t.replace("opacity .2s", "opacity .5s")), /transition-duration: 0\.2s → 0\.5s/);
  jedan(await prema((t) => t.replace("opacity:.6}", "opacity:.7}")), /opacity: 0\.6 → 0\.7 .*miš/);
});

test("a missing reduced-motion rule is reported", async () => {
  const r = await prema((t) => t.replace("{.znak{animation:none}}", "{}"));
  assert.ok(r.broj > 0);
  assert.ok(r.redci.every((x) => x.includes("smanjeno kretanje")), r.redci.join("\n"));
});

test("a missing button is a difference, and so is one that appears only with us", async () => {
  const bez = await prema((t) => t.replace('<button id="c">Treći</button>', ""));
  assert.ok(bez.redci.some((x) => /nema kod nas: button#c „Treći”/.test(x)), bez.redci.join("\n"));
  const vise = await prema((t) => t.replace('<button id="c">', '<button id="x">Novi</button><button id="c">'));
  assert.ok(vise.redci.some((x) => /nema u uzoru: button#x „Novi”/.test(x)), vise.redci.join("\n"));
});

test("a dialog that does not open and a step that cannot be made are reported", async () => {
  const r = await prema((t) => t.replace("showModal()", "blur()"));
  assert.ok(r.redci.some((x) => /dialog#d .*open: /.test(x) && /prozor/.test(x)), r.redci.join("\n"));
  const bez = await prema((t) => t, { stanja: [{ ime: "nema ga", koraci: [], koraciNas: [["izmisljeni", "#a"]] }], sirine: [400], teme: ["light"] });
  assert.match(bez.redci[0], /stanje nije dosegnuto/);
});

test("an agreed deviation is left out, and a stale one is named", async () => {
  const odstupanja = [{ selektor: "#b", svojstvo: "opacity", razlog: "r" }, { selektor: "#c", svojstvo: "opacity", razlog: "r" }];
  const r = await prema((t) => t.replace("opacity:.6}", "opacity:.7}"), { odstupanja });
  assert.equal(r.broj, 0, r.redci.join("\n"));
  assert.deepEqual(r.neiskoristeno, [odstupanja[1]]);
  assert.match(provjeriOpis({ uzor: { adresa: "a" }, nas: { adresa: "b" }, odstupanja: [{ selektor: "#b", svojstvo: "opacity" }] })[0], /razlog/);
});

test("a wrapper the original does not have can be named and is then transparent", async () => {
  const omotaj = (t) => t.replace('<p class="znak">Tekst <b>rada</b></p>', '<div class="omot"><p class="znak">Tekst <b>rada</b></p></div>').replace("</style>", ".omot{display:contents}</style>");
  assert.ok((await prema(omotaj)).broj > 0);
  assert.equal((await prema(omotaj, { omotaci: [{ selektor: ".omot", razlog: "r" }] })).broj, 0);
});

test("pairing keeps the order and leaves the odd one out", () => {
  const e = (tekst, klase = []) => ({ oznaka: "li", id: "", klase, tekst, ime: "", djeca: [], potpis: tekst });
  const parovi = spari([e("a"), e("b"), e("c")], [e("a"), e("c")]);
  assert.deepEqual(parovi.map(([x, y]) => [x?.tekst, y?.tekst]), [["a", "a"], ["b", undefined], ["c", "c"]]);
});
