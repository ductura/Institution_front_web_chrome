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

test("rekurzivna pomoćna funkcija ne ruši analizu, a podatak u njoj se nalazi", () => {
  assert.deepEqual(nalazi("const blok = (b) => '<p>' + b.t + (b.d || []).map(blok).join('') + '</p>';\nel.innerHTML = blok(o);"), ["nezasticeno b.t"]);
});

test("adresa iz podatka u href, src, setAttribute, window.open i location traži provjeru", () => {
  const f = (tijelo) => nalazi(`function f(o, el) { ${tijelo} }`);
  for (const t of ["el.href = o.url", "el.src = o.url", "el.setAttribute('href', o.url)", "window.open(o.url)", "location.href = o.url"]) assert.deepEqual(f(t), ["nezasticeno o.url"], t);
  assert.deepEqual(f("el.src = 'a.svg'; el.setAttribute('title', o.ime); el.textContent = o.ime"), []);
});

test("ime atributa ili svojstva elementa iz varijable traži provjeru", () => {
  assert.deepEqual(nalazi("function f(o, ime, el) { el.setAttribute(ime, o.v); }"), ["provjeri el.setAttribute(ime, o.v)"]);
  assert.deepEqual(nalazi("function f(o, ime) { document.querySelector('b')[ime] = o.v; }"), ["provjeri document.querySelector('b')[ime] = o.v"]);
});

test("poruka bez cilja i primatelj bez provjere izvora se prijavljuju", () => {
  assert.deepEqual(nalazi("function f(o) { parent.postMessage(o, '*'); }"), ["provjeri parent.postMessage(o, '*')"]);
  assert.equal(nalazi("addEventListener('message', (e) => { x(e.data); });").length, 1);
  assert.deepEqual(nalazi("addEventListener('message', (e) => { if (e.origin !== location.origin) return; x(e.data); });"), []);
});

test("ono što CSP aplikacije blokira ima svoju oznaku", () => {
  const vrste = analiziraj([{ ime: "a.js", tekst: "el.innerHTML = '<b style=\"top:1px\" onclick=\"x()\">a</b>'; eval('1');" }]).nalazi.map((n) => `${n.stanje} ${n.csp}`);
  assert.deepEqual(vrste.sort(), ["csp eval", "csp on", "csp style"]);
});

test("stanje na <body>, mjerači i stil iz skripte popisani su za spajanje", () => {
  const { mjesta } = analiziraj([{ ime: "a.js", tekst: "document.body.classList.add('x');\nrequestAnimationFrame(f);\nnew CSSStyleSheet();" }]);
  const vrste = mjesta.map((m) => m.vrsta);
  for (const v of ["stanje na <html> ili <body>", "requestAnimationFrame", "stil iz skripte (ograda ga ne obuhvaća)"]) assert.ok(vrste.includes(v), v);
});

test("on…= i style= nađu se i velikim slovima, bez navodnika i iza znaka > u atributu, svaki jednom", () => {
  const vrste = (ime, tekst) => analiziraj([{ ime, tekst }]).nalazi.filter((n) => n.stanje === "csp").map((n) => n.csp).sort();
  for (const o of ['<img src=x onError="a()">', "<img src=x onerror=a()>", '<img title="a>b" onerror=a()>', "<img/onerror=a()>"]) {
    assert.deepEqual(vrste("a.html", `<body>${o}</body>`), ["on"], o);
    if (!o.includes("a>b")) assert.deepEqual(vrste("a.js", `el.innerHTML = \`${o}\`;`), ["on"], o);
  }
  assert.deepEqual(vrste("a.html", "<body><p STYLE=top:1px>a</p></body>"), ["style"]);
  assert.deepEqual(vrste("a.js", "el.innerHTML = '<p STYLE=top:1px>a</p>';"), ["style"]);
  assert.deepEqual(vrste("a.js", "x = 'only one = two'; y = 'a < b, once = c';"), []);
});
