import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { bezIda, greskeOpisa, ispitanoKontrola, isti, izvuci, jeGreska, jeUspjeh, kazeGresku, kontrola, noviRedci, popuni, presuda, produlji, sazmi, zastoPrije } from "./pravila.mjs";

const primjeri = new URL("./primjeri/", import.meta.url);
const primjer = () => JSON.parse(readFileSync(new URL("objave-kolegija.zivo.json", primjeri), "utf8"));

test("priloženi opisi su ispravni", () => {
  const datoteke = readdirSync(primjeri);
  assert.ok(datoteke.length > 0);
  for (const d of datoteke) assert.deepEqual(greskeOpisa(JSON.parse(readFileSync(new URL(d, primjeri), "utf8"))), [], d);
});

test("opis s rupom se odbija i imenuje polje", () => {
  const uz = (mijenjaj) => { const o = primjer(); mijenjaj(o); return greskeOpisa(o).join("\n"); };
  assert.match(uz((o) => { o.radnje = []; }), /radnje: nema nijedne/);
  assert.match(uz((o) => { o.radnje = []; o.bezRadnji = true; }), /bezRadnji: nedostaje tekst/);
  assert.equal(uz((o) => { o.radnje = []; o.bezRadnji = "samo čitanje"; }), "");
  assert.match(uz((o) => { o.radnja = []; }), /nepoznato polje „radnja”/);
  assert.match(uz((o) => { delete o.radnje[0].trajno; }), /radnje\[0\]\.trajno/);
  assert.match(uz((o) => { o.radnje[0].zahtjev = "GET /api/v1/me"; }), /zahtjev/);
  assert.match(uz((o) => { delete o.radnje[0].koraci[1].tekst; }), /koraci\[1\]\.tekst/);
  assert.match(uz((o) => { o.bezUcinka = [{ kontrola: "button:X", razlog: "" }]; }), /bezUcinka\[0\]\.razlog/);
  assert.match(uz((o) => { delete o.vrijednosti; }), /\{kolegij\} nije u vrijednosti/);
  assert.match(uz((o) => { o.radnje[0].koraci[0] = { klikni: "Nova objava" }; }), /uloga:ime/);
});

test("kontrola, vrijednosti i putanje", () => {
  assert.deepEqual(kontrola("button:Rok: danas [2]"), { uloga: "button", ime: "Rok: danas", redni: 2 });
  assert.throws(() => kontrola("button:X [0]"));
  assert.equal(popuni("Objava {a}", { a: "1" }), "Objava 1");
  assert.throws(() => popuni("{b}", {}), /\{b\}/);
  assert.equal(izvuci({ courses: [{ id: "k1" }] }, "courses.0.id"), "k1");
  assert.throws(() => izvuci({ courses: [] }, "courses.0.id"));
  assert.ok(isti("POST /api/v1/a/*/b", "POST", "/api/v1/a/1/b"));
  assert.ok(!isti("POST /api/v1/a/*/b", "PUT", "/api/v1/a/1/b"));
  assert.ok(!isti("POST /api/v1/a/*", "POST", "/api/v1/a/1/b"));
  assert.equal(bezIda("/api/v1/x/0b9f6c1e-1d2a-4c3b-8e4f-5a6b7c8d9e01/y"), "/api/v1/x/*/y");
});

test("poruke o grešci i uspjehu", () => {
  for (const t of ["Nije potvrđeno je li objava poslana.", "Došlo je do pogreške.", "Popis trenutačno nedostupan", "Postavke još nisu dostupne na poslužitelju.", "Nemate pravo na ovaj zadatak."]) { assert.ok(jeGreska(t), t); assert.ok(!jeUspjeh(t), t); }
  for (const t of ["Objava je poslana.", "Spremljeno na poslužitelju"]) { assert.ok(jeUspjeh(t), t); assert.ok(!jeGreska(t), t); }
  for (const t of ["Još nema objava.", "Nastavnik još nije objavio obavijest.", "Još se nitko nije upisao", "Nemate važeću vezu za kalendar."]) { assert.ok(!jeGreska(t), t); assert.ok(!jeUspjeh(t), t); }
  assert.deepEqual(noviRedci("a\n b", "b\nc\n"), ["c"]);
});

test("dugi nazivi mijenjaju samo imena i naslove", () => {
  const d = produlji({ id: "k1", name: "Kolegij", state: "open", items: [{ title: "Rad", dueAt: "2026-11-08", courseName: "K" }], note: null });
  assert.equal(d.id, "k1"); assert.equal(d.state, "open"); assert.equal(d.items[0].dueAt, "2026-11-08"); assert.equal(d.note, null);
  for (const x of [d.name, d.items[0].title, d.items[0].courseName]) assert.ok(x.length > 60 && x.length <= 118);
});

test("presuda nikad ne hvali ono što nije izvedeno", () => {
  const osnova = { provjera: "zivo", posluzitelj: "stog", izvedeno: 2, ocekivano: 2, nalazi: [], neprovjereno: [], radnji: 1 };
  assert.ok(presuda(osnova).ok);
  assert.match(presuda(osnova).tekst, /stvarnom poslužitelju/);
  const lazni = presuda({ ...osnova, posluzitelj: "lazni" });
  assert.match(lazni.tekst, /TRAJNOST NIJE DOKAZANA/); assert.doesNotMatch(lazni.tekst, /^U REDU/);
  assert.match(presuda({ ...osnova, radnji: 0 }).tekst, /trajnost nije ispitivana/);
  for (const lose of [{ izvedeno: 0, ocekivano: 0 }, { izvedeno: 1 }, { neprovjereno: ["x"] }, { nalazi: ["x"] }]) {
    const p = presuda({ ...osnova, ...lose });
    assert.equal(p.ok, false); assert.doesNotMatch(p.tekst, /U REDU/);
  }
});

test("isti nalaz ispisuje se jednom, s mjestima", () => {
  assert.deepEqual(sazmi(["500 » nema poruke", "403 » nema poruke", "drugo"]), ["drugo", "nema poruke [403; 500]"]);
});

test("upozorenje koje stoji i uz uredne podatke nije poruka o grešci", () => {
  const s = (tekst, ...upozorenja) => ({ tekst, upozorenja });
  const redovno = s("Popis\nRok je blizu", "Rok je blizu"), prazno = s("Popis\nPopis nije objavljen.", "Popis nije objavljen.");
  assert.equal(kazeGresku(s("Popis\nRok je blizu", "Rok je blizu"), redovno, prazno), false);
  assert.equal(kazeGresku(s("Popis\nPopis nije objavljen.", "Popis nije objavljen."), redovno, prazno), false);
  assert.equal(kazeGresku(s("Popis", "Rok je blizu", "Pokušaj kasnije"), redovno, prazno), true);
  assert.equal(kazeGresku(s("Popis\nPopis se nije učitao."), redovno, prazno), true);
});

test("nepročitano stanje prije radnje nije dokaz", () => {
  assert.equal(zastoPrije(false), null);
  assert.match(zastoPrije(true), /i prije radnje/);
  assert.match(zastoPrije(null), /ne može se pročitati/);
});

test("samo onemogućene ili već odabrane kontrole nisu ispitane kontrole", () => {
  const nula = { zive: 0, poveznice: 0, izuzete: 0, onemogucene: 3, odabrane: 1 };
  assert.equal(ispitanoKontrola(nula), false);
  for (const x of ["zive", "poveznice", "izuzete"]) assert.equal(ispitanoKontrola({ ...nula, [x]: 1 }), true);
});
