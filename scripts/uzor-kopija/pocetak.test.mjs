import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, test } from "node:test";

import { dohvati, provjeri, slozi, zapisi } from "./kopija.mjs";
import { dopuni, pocni, sazmiPopis } from "./pocetak.mjs";

const mape = [];
afterEach(() => { for (const m of mape.splice(0)) rmSync(m, { recursive: true, force: true }); });

const DATOTEKE = {
  "p/i.html": '<html data-theme="dark"><head><link rel="stylesheet" href="s.css"><script src="nema.js"></script></head><body><p>a</p><iframe src="o/o.html"></iframe><script src="a.js"></script></body></html>',
  "p/s.css": "@font-face{font-family:F;src:url(f.woff2)} :root{font-size:14px} body{margin:0} .a{width:1rem}",
  "p/f.woff2": Buffer.from([0, 1, 2]),
  "p/a.js": "document.body.classList.add('x');\nfunction f(o) { el.innerHTML = `<b>${o.ime}</b>`; }\n",
  "p/o/o.html": '<link rel="stylesheet" href="o.css">', "p/o/o.css": ".o{color:red}", "p/visak.md": "",
};
const izvor = { popis: async () => Object.keys(DATOTEKE), citaj: async (p) => Buffer.from(DATOTEKE[p]) };
const ODAKLE = { repo: "a/b", commit: "0".repeat(40) };

async function pocni_(postavke = {}) {
  const k = mkdtempSync(join(tmpdir(), "uzor-pocetak-"));
  mape.push(k);
  const r = await pocni(k, "z", ODAKLE, ["p/i.html"], izvor, { u: "app", ...postavke });
  const put = join(k, "docs/uzori/z/uzor.json");
  return { k, r, citaj: () => JSON.parse(readFileSync(put, "utf8")), pisi: (o) => writeFileSync(put, JSON.stringify(o)) };
}
/** Čovjek odgovara na sve što početni opis pita. */
function odluci(o) {
  o.css.fontovi = "zadrzi";
  for (const w of Object.keys(o.css.upozorenja)) o.css.upozorenja[w] = "proba";
  for (const x of [...(o.izostavljeno ?? []), ...o.objasnjeno]) x.razlog = "proba";
  return o;
}

test("sve odluke izlaze u jednom pokretanju, a nijedna nije popunjena", async () => {
  const { k, r, citaj } = await pocni_();
  const o = citaj(), greske = r.greske.join("\n");
  assert.match(greske, /@font-face/);
  assert.match(greske, /upozorenje bez objašnjenja/);
  assert.match(greske, /i\.html učitava nema\.js/);
  assert.equal(o.css.fontovi, null);
  assert.deepEqual(Object.values(o.css.upozorenja), [""]);
  assert.deepEqual(o.izostavljeno, [{ putanja: "nema.js", razlog: "" }]);
  assert.deepEqual(o.objasnjeno.map((x) => [x.izraz, x.razlog]), [["o.ime", ""]]);
  assert.deepEqual(r.nekoristene, ["visak.md"]);
  assert.ok(provjeri(k, "z").greske.length > 0);
});

test("nakon odluka kopija prolazi; prazan razlog i dalje pada", async () => {
  const { k, citaj, pisi } = await pocni_();
  const o = odluci(citaj());
  o.objasnjeno[0].razlog = "";
  pisi(o);
  await dohvati(k, "z", izvor);
  zapisi(k, "z", slozi(k, "z"));
  assert.match(provjeri(k, "z").greske.join("\n"), /nova nezaštićena interpolacija: a\.js: o\.ime/);
  pisi(odluci(citaj()));
  zapisi(k, "z", slozi(k, "z"));
  assert.deepEqual(provjeri(k, "z").greske, []);
  assert.equal(readFileSync(join(k, "app/i.html"), "utf8"), '<p>a</p><iframe src="o/o.html"></iframe>\n');
  assert.match(readFileSync(join(k, "app/a.js"), "utf8"), /^document\.querySelector\('\.z-tijelo'\)\.classList/);
});

test("stil stranice u okviru ostaje bez ograde", async () => {
  const { k, citaj, pisi } = await pocni_();
  pisi(odluci(citaj()));
  zapisi(k, "z", slozi(k, "z"));
  assert.equal(readFileSync(join(k, "app/o/o.css"), "utf8"), DATOTEKE["p/o/o.css"]);
  assert.match(readFileSync(join(k, "app/s.css"), "utf8"), /\.z-uzor/);
});

test("--samostalno ne dira ni stil ni skripte", async () => {
  const { k, citaj, pisi } = await pocni_({ samostalno: true });
  const o = citaj();
  assert.equal(o.css, false);
  assert.deepEqual(o.izmjene, []);
  for (const x of o.izostavljeno) x.razlog = "proba";
  pisi(o);
  const s = slozi(k, "z");
  assert.deepEqual(s.greske, []);
  assert.ok(s.izlazi.every((x) => x.kako === "jednako izvorniku"));
});

test("--dopuni čuva odluke i razloge", async () => {
  const { k, citaj, pisi } = await pocni_();
  const o = odluci(citaj());
  pisi(o);
  assert.deepEqual(dopuni(k, "z").prazno, { upozorenja: 0, izostavljeno: 0, objasnjeno: 0 });
  assert.deepEqual(citaj(), o);
});

test("postojeći opis se ne prepisuje", async () => {
  const { k } = await pocni_();
  await assert.rejects(pocni(k, "z", ODAKLE, ["p/i.html"], izvor, { u: "app" }), /već postoji/);
});

test("popis se sažima na mapu samo kad je odabrano sve u njoj", () => {
  assert.deepEqual(sazmiPopis(["a/1", "a/2", "b"], ["a/1", "a/2", "b", "c"]), ["a", "b"]);
  assert.deepEqual(sazmiPopis(["a/1", "b"], ["a/1", "a/2", "b"]), ["a/1", "b"]);
  assert.deepEqual(sazmiPopis(["a/1", "b"], ["a/1", "b"]), ["."]);
});
