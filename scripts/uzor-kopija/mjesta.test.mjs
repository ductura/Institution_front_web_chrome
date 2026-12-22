import assert from "node:assert/strict";
import { test } from "node:test";

import { analiziraj } from "./mjesta.mjs";

const ESC = "const esc = (v) => String(v).replace(/[&<>\"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '\"': '&quot;' })[c]);\n";
const nalazi = (...tekstovi) => analiziraj(tekstovi.map((tekst, i) => ({ ime: `s${i}.js`, tekst }))).nalazi.map((n) => `${n.stanje} ${n.izraz}`);

test("nezaštićena interpolacija se nalazi, u predlošku i u zbrajanju", () => {
  assert.deepEqual(nalazi("function f(o) { el.innerHTML = `<b>${o.ime}</b>`; }"), ["nezasticeno o.ime"]);
  assert.deepEqual(nalazi("const student = 'Ana Anić';\nel.innerHTML = '<b>' + student + '</b>';"), ["nezasticeno student"]);
});

test("zaštićena, brojčana i doslovna vrijednost se ne prijavljuju", () => {
  assert.deepEqual(nalazi(`${ESC}function f(o, a) { el.innerHTML = \`<b title="\${esc(o.t)}">\${esc(o.ime)} \${a.length + 1} \${o.ok ? 'da' : 'ne'}</b>\`; }`), []);
});

test("zaštita se prepoznaje po tijelu, ne po imenu", () => {
  assert.deepEqual(nalazi("const esc = (v) => String(v);\nfunction f(o) { el.innerHTML = `<b>${esc(o.ime)}</b>`; }"), ["nezasticeno esc(o.ime)"]);
  assert.deepEqual(nalazi("function f(o) { el.innerHTML = `<b>${esc(o.ime)}</b>`; }"), ["provjeri esc(o.ime)"]);
});

test("argument pomoćne funkcije provjerava se na mjestu poziva", () => {
  const gumb = "const gumb = (natpis) => `<button>${natpis}</button>`;\n";
  assert.deepEqual(nalazi(`${gumb}function f(o) { el.innerHTML = gumb(o.ime); }`), ["nezasticeno o.ime"]);
  assert.deepEqual(nalazi(`${gumb}el.innerHTML = gumb('Spremi');`), []);
});

test("zaštita izložena preko window prati se u drugu skriptu", () => {
  assert.deepEqual(nalazi(`(() => { ${ESC} window.D = { h: esc }; })();`, "(() => { const { h } = D; function f(o) { el.innerHTML = `<b>${h(o.ime)}</b>`; } })();"), []);
});

test("URL i on…= ostaju za provjeru i uz zaštitu", () => {
  assert.deepEqual(nalazi(`${ESC}function f(o) { el.innerHTML = \`<a href="\${esc(o.url)}">x</a>\`; }`), ["provjeri esc(o.url)"]);
});

test("mjesta spajanja nose datoteku i redak", () => {
  const { mjesta } = analiziraj([{ ime: "a.js", tekst: "document.addEventListener('keydown', f);\nlocalStorage.setItem('k', 1);\nsetTimeout(f, 1);\nel.insertAdjacentHTML('beforeend', '<i></i>');\nfetch('/x');" }]);
  assert.deepEqual(mjesta.map((m) => `${m.redak} ${m.vrsta}`), ["1 osluškivač na document/window", "2 localStorage", "3 setTimeout i setInterval", "4 insertAdjacentHTML", "5 fetch i mreža"]);
});
