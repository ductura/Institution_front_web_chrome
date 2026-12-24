import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { neizmjereno, posluzi, redakIshoda, stranicaUOgradi, uRedu } from "./pokreni.mjs";

test("tijelo stranice dolazi u elemente ograde s atributima <html> i <body>", () => {
  const html = stranicaUOgradi('<html lang="hr" data-theme="light"><head></head><body class="fr" id="b"><p>$1</p></body></html>', { korijen: ".z-uzor", tijelo: ".z-tijelo" });
  assert.match(html, /<body><div data-uzor-ograda="" class="z-uzor" data-theme="light"><div data-uzor-ograda="" class="z-tijelo fr" id="b"><p>\$1<\/p><\/div><\/div><\/body>/);
  assert.match(stranicaUOgradi("<html><body>a</body></html>", { korijen: "[data-z]" }), /<div data-uzor-ograda="" data-z>a<\/div>/);
});

test("poslužitelj daje samo datoteke iz svoje mape", async () => {
  const m = mkdtempSync(join(tmpdir(), "uzor-posluzi-"));
  mkdirSync(join(m, "a"));
  writeFileSync(join(m, "a/x.css"), "a{}");
  writeFileSync(join(m, "tajna.txt"), "t");
  const s = await posluzi(join(m, "a"), { zaglavlja: () => ({ "X-Proba": "1" }) });
  try {
    const r = await fetch(`${s.adresa}/x.css`);
    assert.deepEqual([r.status, r.headers.get("content-type"), r.headers.get("x-proba"), await r.text()], [200, "text/css; charset=utf-8", "1", "a{}"]);
    assert.equal((await fetch(`${s.adresa}/%2e%2e%2ftajna.txt`)).status, 404);
  } finally { await s.zatvori(); rmSync(m, { recursive: true, force: true }); }
});

test("razlika, nova greška i CSP kršenje znače da kopija nije u redu", () => {
  const i = { stranica: "i.html", sirina: 400, uzCsp: true, elemenata: 1, klikova: 1, sveKliknuto: true, slike: { pocetak: true, kraj: false }, razlika: null, uUzoru: [], nove: [], csp: new Map() };
  assert.ok(uRedu(i));
  for (const x of [{ razlika: "x" }, { nove: ["y"] }, { csp: new Map([["style-src-attr inline", 2]]) }]) assert.equal(uRedu({ ...i, ...x }), false);
  assert.match(redakIshoda({ ...i, nove: ["y"], csp: new Map([["style-src-attr inline", 2]]) }), /NIJE U REDU[\s\S]*na kraju različita[\s\S]*novo: y\n {2}CSP blokira style-src-attr inline ×2/);
});

test("prazna stranica, nijedan klik i prekinuto klikanje nisu prolaz", () => {
  const i = { stranica: "i.html", sirina: 400, uzCsp: false, elemenata: 5, klikova: 2, sveKliknuto: true, slike: { pocetak: true, kraj: true }, razlika: null, uUzoru: [], nove: [], csp: new Map() };
  assert.ok(uRedu(i));
  for (const [x, tekst] of [[{ elemenata: 0, klikova: 0, bezKontrola: "tekst" }, /prazna/], [{ klikova: 0 }, /nijedan klik/], [{ sveKliknuto: false }, /klikanje je stalo/], [{ bezKontrola: "tekst" }, /suvišan/]]) {
    assert.equal(uRedu({ ...i, ...x }), false);
    assert.match(redakIshoda({ ...i, ...x }), tekst);
  }
  assert.deepEqual(neizmjereno({ ...i, klikova: 0, bezKontrola: "samo tekst" }), []);
});
