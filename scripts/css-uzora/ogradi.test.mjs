import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { deklaracije, ogradi } from "./ogradi.mjs";
import { nadjiOpise, slozi } from "./uzorci.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const R = { korijen: ".R", kljuc: "r" };
const sel = (selektor, postavke = R) => ogradi(`${selektor}{x:y}`, postavke).css.replace("{x:y}", "");

test("every selector gets exactly one class, and the document maps to the root", () => {
  assert.equal(sel(".a > b, #c:hover"), ".R .a > b, .R #c:hover");
  assert.equal(sel(":root"), ":root .R");
  assert.equal(sel("html,body"), "html .R, body .R");
  assert.equal(sel(":root[data-theme=light]"), ":root[data-theme=light] .R");
  assert.equal(sel(":root[data-theme=light] .a"), ":root[data-theme=light] .R .a");
  assert.equal(sel(":root[data-paper=dark] ::highlight(find)"), ":root .R[data-paper=dark] ::highlight(find)");
  assert.equal(sel("body.karta>:not(#karta,dialog)"), "body .R.karta > :not(#karta,dialog)");
  assert.equal(sel("body:has(dialog[open]) #x"), "body .R:has(dialog[open]) #x");
  assert.equal(sel(":root.wheel body .a"), ":root body .R.wheel .a");
});

test("universal rules reach the root element itself", () => {
  assert.equal(sel("*"), ".R, .R *");
  assert.equal(sel("*::before"), ".R::before, .R *::before");
  assert.equal(sel("::selection"), ".R::selection, .R ::selection");
});

test("a separate body element keeps the cascade between :root and body", () => {
  const o = { ...R, tijelo: ".B" };
  assert.equal(sel("body.typing #x", o), "body .B.typing #x");
  assert.equal(sel(":root", o), ":root .R");
  assert.equal(sel(":root.wheel body", o), ":root body :where(.R).wheel .B");
});

test("a dialog outside the root gets the variables and its own rules, not the page layout", () => {
  const o = { ...R, izvan: [".P"] };
  assert.equal(sel(":root[data-theme=light]", o), ":root[data-theme=light] .R, :root[data-theme=light] .P");
  assert.equal(sel("body", o), "body .R");
  assert.equal(sel("dialog.wide::backdrop", o), ".R dialog.wide::backdrop, dialog.P.wide::backdrop, .P dialog.wide::backdrop");
  assert.equal(sel(".a .b", o), ".R .a .b, .P.a .b, .P .a .b");
});

test("values, media queries and comments stay as they are; animation names get the key", () => {
  const css = `/* a{b} */
@media (max-width:900px) and (prefers-reduced-motion:no-preference){ .a{content:"};{";animation:fade .2s ease-in both,spin 1s;background:url("data:x;y")} }
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes spin{to{rotate:1turn}}
.fade{animation-name:fade;transition:opacity .2s;color:red;}`;
  const { css: izlaz, upozorenja } = ogradi(css, R);
  assert.deepEqual(upozorenja, []);
  assert.match(izlaz, /^\/\* a\{b\} \*\/\n@media \(max-width:900px\) and \(prefers-reduced-motion:no-preference\)\{ \.R \.a\{/);
  assert.match(izlaz, /animation:r-fade \.2s ease-in both,r-spin 1s;/);
  assert.match(izlaz, /@keyframes r-fade\{from\{opacity:0\}to\{opacity:1\}\}/);
  assert.match(izlaz, /\.R \.fade\{animation-name:r-fade;transition:opacity \.2s;color:red;\}$/);
  const bezKljuca = (d) => d.replaceAll("r-fade", "fade").replaceAll("r-spin", "spin");
  assert.deepEqual(deklaracije(izlaz).map(bezKljuca), deklaracije(css));
});

test("whatever cannot be scoped safely is refused", () => {
  const pada = (css, poruka, o = R) => assert.throws(() => ogradi(css, o), poruka);
  pada(".a{&:hover{x:y}}", /ugniježđena/);
  pada('@import "x.css";', /nije podržana/);
  pada("@property --a{syntax:'*'}", /nije podržano/);
  pada(".a body{x:y}", /usred selektora/);
  pada(":is(body,.a) b{x:y}", /unutar zagrada/);
  pada("@font-face{src:x}", /font-face/);
  pada(".a{background:url(x.png)}", /url\(\)/);
  pada(".a{x:y", /zatvoren/);
  pada(".a{x:y}", /jedna klasa/, { ...R, korijen: ".a .b" });
});

test("agreed declarations are left out, and one that is not in the original is refused", () => {
  const css = ".q{border-left:3px solid red;color:blue}\n@media print{.a:before,\n.b:before{top:0;border-left:1px solid}}\n.c{border-left:0}";
  const izostavi = [{ selektor: ".q", svojstvo: "border-left", razlog: "r" }, { selektor: ".a:before, .b:before", svojstvo: "border-left", razlog: "r" }];
  const { css: izlaz } = ogradi(css, { korijen: "[data-predani-rad]", kljuc: "pr", izostavi });
  assert.equal(izlaz, "[data-predani-rad] .q{color:blue}\n@media print{[data-predani-rad] .a:before, [data-predani-rad] .b:before{top:0}}\n[data-predani-rad] .c{border-left:0}");
  assert.throws(() => ogradi(css, { ...R, izostavi: [{ selektor: ".x", svojstvo: "border-left", razlog: "r" }] }), /ne postoji u uzoru/);
  assert.throws(() => ogradi(css, { ...R, izostavi: [{ selektor: ".q", svojstvo: "border-left" }] }), /razlog/);
});

test("a cascade the single root element cannot keep is reported", () => {
  assert.match(ogradi(":root{font:15px a}body{font-size:14px}", R).upozorenja[0], /font.*tijelo/);
  assert.deepEqual(ogradi(":root{font:15px a}body{font-size:14px}", { ...R, tijelo: ".B" }).upozorenja, []);
  assert.match(ogradi(":root{font-size:15px}.a{margin:1rem}", R).upozorenja[0], /rem/);
});

test("a description builds the copy with the deviations after it, and an edited original is refused", () => {
  const root = mkdtempSync(join(tmpdir(), "css-uzora-"));
  try {
    const mapa = join(root, "packages/app/src/x");
    mkdirSync(mapa, { recursive: true });
    const css = ":root{--gold:#805b20}\n@keyframes in-x{to{opacity:1}}\n.a{color:var(--gold)}\n";
    const opis = {
      izvor: { repo: "ductura/.github", commit: "0".repeat(40), putanja: "prototipovi/x/stil.css" },
      datoteka: "/docs/uzori/x/stil.css", sha256: createHash("sha256").update(css).digest("hex"), izlaz: "stil.ograden.css",
      odstupanja: "odstupanja.css", korijen: ".R", kljuc: "r",
    };
    const izvornik = join(root, "docs/uzori/x/stil.css");
    mkdirSync(dirname(izvornik), { recursive: true });
    writeFileSync(izvornik, css);
    writeFileSync(join(mapa, "odstupanja.css"), ":root[data-theme=light]{--gold:var(--cta-fill)}\n.a{animation:in-x 1s}\n");
    writeFileSync(join(mapa, "x.uzor.json"), JSON.stringify(opis));
    const [putanja] = nadjiOpise(root);
    const { greske, tekst } = slozi(root, putanja);
    assert.deepEqual(greske, []);
    assert.ok(tekst.indexOf(".R .a{color") < tekst.indexOf(":root[data-theme=light] .R{--gold:var(--cta-fill)}"));
    assert.match(tekst, /\.R \.a\{animation:r-in-x 1s\}/);
    writeFileSync(izvornik, `${css} `);
    assert.match(slozi(root, putanja).greske[0], /nije jednak izvorniku/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("every copied prototype in the repository matches its original and its scoped file is current", () => {
  for (const putanja of nadjiOpise(repo)) {
    const { greske, izlaz, tekst, ime } = slozi(repo, putanja);
    assert.deepEqual(greske, [], ime);
    assert.ok(existsSync(izlaz), `${ime}: izlaz ne postoji`);
    assert.equal(readFileSync(izlaz, "utf8"), tekst, `${ime}: pokreni node scripts/css-uzora/cli.mjs`);
  }
});
