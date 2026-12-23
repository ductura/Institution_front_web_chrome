import assert from "node:assert/strict";
import { test } from "node:test";

import { Zbirka, ostaciUzora, precaci, primijeniOdstupanja, spari, usporediPokrenute, usporediStabla, uzrociStila } from "./stablo.mjs";
import { provjeriOpis, zakljucak } from "./usporedi.mjs";

let broj = 0;
const e = (tekst, dodatno = {}) => ({ broj: `0:${broj++}`, oznaka: "li", id: "", klase: [], tekst, ime: "", atributi: {}, pomak: "0 0", kutija: [0, 0, 10, 10], sazetak: "s", odstupanja: [], djeca: [], potpis: tekst, ...dodatno });

test("pairing keeps the order and leaves the odd one out", () => {
  const parovi = spari([e("a"), e("b"), e("c")], [e("a"), e("c")]);
  assert.deepEqual(parovi.map(([x, y]) => [x?.tekst, y?.tekst]), [["a", "a"], ["b", undefined], ["c", "c"]]);
});

test("elements without a counterpart are reported on both sides, and pairs are returned by number", () => {
  const [a, b] = [e("", { djeca: [e("a"), e("b", { oznaka: "p" })], potpis: "1" }), e("", { djeca: [e("a"), e("x", { oznaka: "h2" })], potpis: "2" })];
  const r = usporediStabla(a, b);
  assert.deepEqual(r.razlike.map((x) => x.svojstvo).sort(), ["nema kod nas", "nema u uzoru"]);
  assert.equal(r.par.get(a.djeca[0].broj), b.djeca[0]);
  assert.equal(r.parova, 2);
});

test("a move of a tenth of a pixel is rounding, half a pixel is a difference", () => {
  const prema = (x) => usporediStabla(e("a"), e("a", { kutija: [x, 0, 10, 10] })).razlike.map((r) => r.vrsta);
  assert.deepEqual(prema(0.1), []);
  assert.deepEqual(prema(0.5), ["polozaj"]);
});

test("an inherited change is kept only where it starts", () => {
  const promjena = { a: { color: "red" }, b: { color: "blue" } };
  const r = uzrociStila([{ uzor: e("a"), nas: e("a"), roditelj: -1, ...promjena }, { uzor: e("b"), nas: e("b"), roditelj: 0, ...promjena }]);
  assert.deepEqual(r.map((x) => x.uzor.tekst), ["a"]);
});

test("started animations are matched by element, and a missing or changed one is named", () => {
  const z = (dodatno) => ({ broj: "0:1", opis: "button.a", odstupanja: [], pseudo: "", vrsta: "transition", ime: "opacity", vrijeme: "200ms ease odgoda 0ms", kadrovi: "", ...dodatno });
  const par = new Map([["0:1", { broj: "0:7" }]]);
  const nase = z({ broj: "0:7", opis: "button.drugo-ime" });
  assert.deepEqual(usporediPokrenute([z()], [nase], par), []);
  assert.match(usporediPokrenute([z()], [{ ...nase, vrijeme: "300ms ease odgoda 0ms" }], par)[0].poslije, /300ms/);
  assert.equal(usporediPokrenute([z()], [], par)[0].poslije, "(ne pokreće se)");
  assert.equal(usporediPokrenute([], [nase], par)[0].prije, "(ne pokreće se)");
  assert.equal(usporediPokrenute([z(), z()], [nase], par).length, 1);
});

test("the same cause on several elements and widths is one line", () => {
  const zbirka = new Zbirka();
  const stil = (svojstvo, uzor) => ({ vrsta: "stil", uzor, nas: null, svojstvo, prije: "8px", poslije: "12px" });
  for (const gdje of ["1440 dark", "400 dark"]) zbirka.dodaj([stil("row-gap", e("a")), stil("column-gap", e("b", { oznaka: "ul" }))], gdje);
  assert.equal(zbirka.broj, 1);
  assert.match(zbirka.redci()[0], /gap: 8px → 12px {2}\[svugdje\]/);
});

test("an agreed deviation needs a selector match, and used ones are remembered", () => {
  const iskoristeno = new Set();
  const r = [{ vrsta: "stil", uzor: e("a", { odstupanja: [0] }), nas: null, svojstvo: "color" }, { vrsta: "stil", uzor: e("b"), nas: null, svojstvo: "color" }];
  assert.equal(primijeniOdstupanja(r, [{ selektor: "#a", svojstvo: "color", razlog: "r" }], iskoristeno).length, 1);
  assert.deepEqual([...iskoristeno], [0]);
});

test("shortcut keys are read from the scripts", () => {
  assert.deepEqual(precaci([`if(e.key==='Escape')x();if(k.toLowerCase()==="f")y();if(e.key===' ')z();if(key==="nesto drugo")n()`]), [" ", "Escape", "f"]);
  assert.deepEqual(precaci([`if(['ArrowRight','ArrowLeft'].includes(e.key))a();switch(x){case 'Escape':b();case 'nesto':c()}`]), ["ArrowLeft", "ArrowRight", "Escape"]);
});

test("demo data is found as whole words, once, at the closest element", () => {
  const vidljivo = [{ opis: "main", tekst: "Rad predala Lana Kovač jučer, ponovljena analiza" }, { opis: "b.ime", tekst: "Lana Kovač" }, { opis: "p", tekst: "Lana Kovačić" }];
  const r = ostaciUzora(vidljivo, ["Lana Kovač", "Ana", "Ivo (mentor)"]);
  assert.equal(r.length, 1);
  assert.match(r[0].poslije, /b\.ime/);
  assert.equal(ostaciUzora([{ opis: "p", tekst: "Lana Kovačić" }], ["Lana Kovač"]).length, 0);
});

test("a description with an unknown field, step or a deviation without a reason is refused", () => {
  const osnova = { uzor: { adresa: "a" }, nas: { adresa: "b" } };
  assert.deepEqual(provjeriOpis(osnova), []);
  assert.match(provjeriOpis({ ...osnova, odstupanja: [{ selektor: "#b", svojstvo: "opacity" }] })[0], /razlog/);
  assert.match(provjeriOpis({ ...osnova, preskoci: [{ selektor: "#b" }] })[0], /razlog/);
  assert.deepEqual([false, ["Ana Kovač", { selektor: ".ime" }, { datoteka: "x.json" }]].flatMap((probniPodaci) => provjeriOpis({ ...osnova, probniPodaci })), []);
  assert.match(provjeriOpis({ ...osnova, probniPodaci: [] })[0], /probniPodaci/);
  assert.match(provjeriOpis({ ...osnova, sirina: 1 })[0], /nepoznato polje/);
  assert.match(provjeriOpis({ ...osnova, stanja: [{ ime: "x", koraci: [["klikni", "#a"]] }] })[0], /nepoznat korak „klikni”/);
});

test("zero differences is a success only when everything was measured", () => {
  const r = { broj: 0, nedosegnuto: [], pokrivenost: { istrazeno: true }, kombinacija: 1, mjerenja: 1, koraka: 1, parova: 1 };
  assert.equal(zakljucak(r).izlaz, 0);
  assert.equal(zakljucak({ ...r, broj: 2 }).izlaz, 1);
  for (const manjka of [{ nedosegnuto: ["x"] }, { pokrivenost: { istrazeno: false } }]) {
    const z = zakljucak({ ...r, ...manjka });
    assert.equal(z.izlaz, 3);
    assert.match(z.tekst, /NIJE POTPUNA/);
  }
});
