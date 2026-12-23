import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";

import { dohvati, provjeri, slozi, zapisi } from "./kopija.mjs";

const mape = [];
afterEach(() => { for (const m of mape.splice(0)) rmSync(m, { recursive: true, force: true }); });

const izvorne = {
  "p/app.js": "function f(o) {\r\n  el.innerHTML = `<b>${o.ime}</b>`;\r\n}\r\n",
  "p/stil.css": ".a { color: red; }\n",
  "p/slika.png": Buffer.from([137, 80, 78, 71, 0, 13, 10, 1]),
};
const izvor = {
  popis: async () => Object.keys(izvorne),
  citaj: async (p) => Buffer.from(izvorne[p]),
};
const OPIS = {
  izvor: { repo: "a/b", commit: "0".repeat(40), mapa: "p" },
  datoteke: [{ iz: ".", u: "app" }],
  css: { korijen: ".u", kljuc: "u" },
  objasnjeno: [{ datoteka: "app.js", izraz: "o.ime", broj: 1, razlog: "proba" }],
};

async function zaslon(dopuna = {}) {
  const korijen = mkdtempSync(join(tmpdir(), "uzor-"));
  mape.push(korijen);
  mkdirSync(join(korijen, "docs/uzori/z"), { recursive: true });
  writeFileSync(join(korijen, "docs/uzori/z/uzor.json"), JSON.stringify({ ...OPIS, ...dopuna }));
  await dohvati(korijen, "z", izvor);
  zapisi(korijen, "z", slozi(korijen, "z"));
  return korijen;
}
const citaj = (k, p) => readFileSync(join(k, p));

test("CRLF izvornik ostaje isti bajt po bajt, a izlaz je LF", async () => {
  const k = await zaslon();
  assert.deepEqual(citaj(k, "docs/uzori/z/izvornik/app.js"), Buffer.from(izvorne["p/app.js"]));
  assert.ok(!citaj(k, "app/app.js").includes("\r"));
  assert.deepEqual(citaj(k, "app/slika.png"), izvorne["p/slika.png"]);
  assert.match(citaj(k, "app/stil.css").toString(), /\.u \.a/);
  assert.deepEqual(provjeri(k, "z").greske, []);
});

test("drugo pokretanje daje isti ishod", async () => {
  const k = await zaslon();
  const stanje = () => ["docs/uzori/z/uzor.json", "docs/uzori/z/spajanje.txt", "app/app.js", "app/stil.css"].map((p) => citaj(k, p).toString());
  const prvo = stanje();
  await dohvati(k, "z", izvor);
  zapisi(k, "z", slozi(k, "z"));
  assert.deepEqual(stanje(), prvo);
});

test("promijenjen bajt izvornika ili izlaza pada", async () => {
  const k = await zaslon();
  writeFileSync(join(k, "app/app.js"), "ručno\n");
  assert.match(provjeri(k, "z").greske.join("\n"), /izlaz nije svjež: app\/app\.js/);
  writeFileSync(join(k, "docs/uzori/z/izvornik/app.js"), "ručno\n");
  assert.match(provjeri(k, "z").greske.join("\n"), /izvornik\/app\.js je mijenjan/);
  await assert.rejects(dohvati(k, "z", izvor), /je mijenjana/);
});

test("drukčiji izvor nije tiho osvježenje", async () => {
  const k = await zaslon();
  await assert.rejects(dohvati(k, "z", { ...izvor, citaj: async () => Buffer.from("x") }), /izvor nema upisani sha256/);
});

test("odstupanja izvan mape zaslona se ne čitaju", async () => {
  const k = await zaslon({ css: { ...OPIS.css, odstupanja: "../../../tajna.css" } });
  writeFileSync(join(k, "tajna.css"), ".tajna { color: red; }\n");
  const s = slozi(k, "z");
  assert.match(s.greske.join("\n"), /odstupanja „\.\.\/\.\.\/\.\.\/tajna\.css” nije dopuštena/);
  assert.ok(!s.izlazi.some((x) => x.bajtovi.includes("tajna")));
});

test("promašen broj zamjena je greška i ništa se ne piše", async () => {
  const k = await zaslon({ izmjene: [{ datoteka: "app.js", trazi: "o.ime", zamijeni: "o.naziv", broj: 2, razlog: "proba" }] });
  assert.match(slozi(k, "z").greske.join("\n"), /očekujem 2, našao 1/);
  assert.throws(() => citaj(k, "app/app.js"), /ENOENT/);
});

test("nova nezaštićena interpolacija koja nije objašnjena pada", async () => {
  const k = await zaslon({ objasnjeno: [] });
  assert.match(provjeri(k, "z").greske.join("\n"), /nova nezaštićena interpolacija: app\.js: o\.ime/);
});

test("odredišta koja razmiču relativnu putanju su greška", async () => {
  Object.assign(izvorne, { "p/i.html": '<script src="d/b.js"></script>', "p/d/b.js": "" });
  try {
    const k = await zaslon({ datoteke: [{ iz: ".", u: "app" }, { iz: "d", u: "drugdje" }] });
    assert.match(slozi(k, "z").greske.join("\n"), /i\.html učitava d\/b\.js po relativnoj putanji/);
  } finally { delete izvorne["p/i.html"]; delete izvorne["p/d/b.js"]; }
});

test("CSP nalaz pada dok nije objašnjen ili dopušten uz razlog", async () => {
  Object.assign(izvorne, { "p/s.js": "el.innerHTML = '<b style=\"top:1px\"></b>';" });
  try {
    assert.match(provjeri(await zaslon(), "z").greske.join("\n"), /CSP blokira: s\.js/);
    assert.deepEqual(provjeri(await zaslon({ csp: { dopusta: ["style"], razlog: "vlastita politika" } }), "z").greske, []);
    await assert.rejects(zaslon({ csp: { dopusta: ["style"] } }), /treba razlog/);
    await assert.rejects(zaslon({ csp: { dopusta: ["eval"], razlog: "x" } }), /smije imati samo/);
  } finally { delete izvorne["p/s.js"]; }
});
