import assert from "node:assert/strict";
import { test } from "node:test";

import { obidiVeze } from "./veze.mjs";

const obidi = (d, stranice) => obidiVeze(stranice, { ima: (p) => p in d, tekst: (p) => d[p], sve: Object.keys(d) });

test("veze se prate kroz oznake, stil, skripte i okvir, a licenca putuje s datotekom", () => {
  const r = obidi({
    "p/i.html": '<link rel="stylesheet" href="../s.css?v=1"><script src="a.js"></script><iframe src="../o/o.html"></iframe><a href="drugi.html">x</a>',
    "s.css": "@font-face{src:url(f/x.woff2)} /* url(ne.png) */", "f/x.woff2": "", "f/OFL.txt": "", "f/y.woff2": "",
    "p/a.js": "el.src = '../slika.svg'; import('./modul.mjs');", "slika.svg": "", "p/modul.mjs": "", "p/drugi.html": "", "o/o.html": "",
  }, ["p/i.html"]);
  assert.deepEqual(r.koristi, ["f/OFL.txt", "f/x.woff2", "o/o.html", "p/a.js", "p/i.html", "p/modul.mjs", "s.css", "slika.svg"]);
  assert.deepEqual(r.okviri, ["o/o.html"]);
  assert.deepEqual(r.nema, []);
});

test("datoteka koje nema javlja se s onim tko je traži; vanjska adresa nije datoteka", () => {
  const r = obidi({ "i.html": '<img src="nema.png"><img src="https://x.hr/a.png"><script src="a.js"></script>', "a.js": "import('./nema.mjs')" }, ["i.html"]);
  assert.deepEqual(r.nema, [{ putanja: "nema.png", tko: "i.html" }, { putanja: "nema.mjs", tko: "a.js" }]);
});
