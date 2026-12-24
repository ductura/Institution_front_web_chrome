import assert from "node:assert/strict";
import { test } from "node:test";

import { blokovi, elementi, zamijeniBlokove } from "./html.mjs";
import { izdvoji, samoTijelo } from "./izdvoji.mjs";
import { analiziraj } from "./mjesta.mjs";

const kratko = (html) => blokovi(html).map((b) => [b.vrsta, b.atributi, b.tijelo]);

test("blokovi se omeđuju kao u pregledniku", () => {
  assert.deepEqual(kratko("<script>a</script ><STYLE media=\"x\">b</Style\n>"), [["script", "", "a"], ["style", ' media="x"', "b"]]);
  assert.deepEqual(kratko('<script data-a="1>2">a</script bla>'), [["script", ' data-a="1>2"', "a"]]);
  assert.deepEqual(kratko("<!-- <script>ne</script>\nda --><p></p><!-- b --!><script>c</script>"), [["komentar", "", " <script>ne</script>\nda "], ["komentar", "", " b "], ["script", "", "c"]]);
  assert.deepEqual(kratko('<script>s = "<!-- </scripts>"</script>'), [["script", "", 's = "<!-- </scripts>"']]);
  for (const x of ["script", "style"]) assert.throws(() => blokovi(`<p>a</p><${x}>bez kraja`), /nije zatvoren/);
  assert.deepEqual(kratko("<svg><style/></svg><script>a</script>"), [["style", "/", ""], ["script", "", "a"]]);
  assert.deepEqual(kratko("<scripta></scripta><styles>"), []);
  assert.equal(zamijeniBlokove("a<!--x-->b<script>c</script>d", (b) => (b.vrsta === "script" ? "$&" : undefined)), "a<!--x-->b$&d");
});

test("skripta s neobičnim završetkom ne promakne ni izdvajanju, ni tijelu, ni analizi", () => {
  const html = '<body><p>a</p><script>el.innerHTML = o.ime;</script >\n<p>b</p></body>';
  assert.deepEqual(izdvoji("s.html", html).nove.map((n) => n.bajtovi.toString()), ["el.innerHTML = o.ime;"]);
  assert.equal(samoTijelo(html), "<p>a</p><p>b</p>\n");
  assert.ok(analiziraj([{ ime: "s.html", tekst: html }], {}).nalazi.some((n) => n.izraz.includes("o.ime")));
});

test("tekst koji samo nalikuje na komentar ili tijelo ne skriva živu skriptu", () => {
  const ispred = ["<!-->", "<!--->", '<p title="<!--">a</p>', "<textarea><!--</textarea>", "<title><!--</title>", "<p a=b'>c</p>", '<p title="</body>">a</p>'];
  for (const x of ispred) {
    const html = `<html><head></head><body>${x}<script>el.innerHTML = o.ime;</script></body></html>`;
    assert.deepEqual(blokovi(html).filter((b) => b.vrsta === "script").map((b) => b.tijelo), ["el.innerHTML = o.ime;"], x);
    assert.equal(izdvoji("s.html", html).nove.length, 1, x);
    assert.equal(samoTijelo(html), `${x}\n`, x);
    assert.ok(analiziraj([{ ime: "s.html", tekst: html }], {}).nalazi.some((n) => n.izraz.includes("o.ime")), x);
  }
  // Komentar sa <script> unutar skripte: preglednik je drži otvorenom i preko prvog </script>.
  assert.deepEqual(blokovi("<script><!-- <script>a</script> --></script><p>b</p>").map((b) => b.tijelo), ["<!-- <script>a</script> -->"]);
  assert.deepEqual(blokovi("<p>a</p>\r\n<script>\r\nb</script >\r\n").map((b) => [b.od, b.tijelo]), [[10, "\r\nb"]]);
});

test("adresa se nađe i kad je u oznaci znak >, a tekst u <textarea> nije oznaka", () => {
  const nadjeni = elementi('<img alt="a>b" src="x.png"><textarea><img src="ne.png"></textarea><template><img src="y.png"></template>');
  assert.deepEqual(nadjeni.flatMap((e) => e.atributi.filter(([k]) => k === "src").map(([, v]) => v)), ["x.png", "y.png"]);
});

test("što je kod odlučuju atributi, ne tekst koji im sliči", () => {
  const vrsta = (atributi) => blokovi(`<script ${atributi}>el.innerHTML = o.ime;</script>`)[0].skripta;
  for (const x of ['data-src="x"', 'data-type="application/json"', 'title="src=a type=application/json"', 'type="module"', 'type=" TEXT/JavaScript "', 'data-defer', 'type=""']) {
    const html = `<html><body><script ${x}>el.innerHTML = o.ime;</script></body></html>`;
    assert.equal(vrsta(x), "kod", x);
    assert.equal(izdvoji("s.html", html).nove.length, 1, x);
    const { nalazi } = analiziraj([{ ime: "s.html", tekst: html }], {});
    assert.ok(nalazi.some((n) => n.izraz.includes("o.ime")) && nalazi.some((n) => n.csp === "umetnuto"), x);
  }
  assert.deepEqual(['src="a.js"', "SRC=a.js", 'type="application/ld+json"', 'type="importmap"', 'type="text/template"'].map(vrsta), ["vanjska", "vanjska", "podaci", "podaci", "podaci"]);
  assert.ok(analiziraj([{ ime: "s.html", tekst: "<SCRIPT>a()</SCRIPT>" }], {}).nalazi.some((n) => n.csp === "umetnuto"));
  // Nepoznata vrsta se ne izdvaja, ali se analizira.
  assert.equal(vrsta('type="text/babel"'), "nepoznato");
  assert.ok(analiziraj([{ ime: "s.html", tekst: '<script type="text/babel">el.innerHTML = o.ime;</script>' }], {}).nalazi.some((n) => n.izraz.includes("o.ime")));
});

test("skripta u SVG stilu i sadržaj iza </body> su greška, a ne tihi gubitak", () => {
  const svg = "<body><svg><style><script>x()</script></style></svg></body>";
  assert.throws(() => blokovi(svg), /unutar <style>/);
  assert.throws(() => samoTijelo(svg), /unutar <style>/);
  assert.deepEqual(kratko("<svg><style><!-- a --></style></svg>").map(([v]) => v), ["style"]);
  assert.throws(() => samoTijelo("<body><p>a</p></body><p>b</p></html>"), /iza <\/body>/);
  // Uz dva </body> preglednik uzima zadnji; ništa se ne gubi.
  assert.match(samoTijelo("<body><p>a</p></body><p>b</p></body>"), /<p>a<\/p>.*<p>b<\/p>/);
  assert.equal(samoTijelo('<body><p>a</p></body>\n<!-- c --><script src="a.js"></script>\n</html>'), "<p>a</p>\n");
});

test("src je vanjska skripta samo u HTML-u, a href samo u SVG-u", () => {
  const vrsta = (html) => blokovi(html)[0].skripta;
  assert.equal(vrsta('<script href="x">a()</script>'), "kod");
  for (const x of ['href="x"', 'xlink:href="x"']) assert.equal(vrsta(`<svg><script ${x}>a()</script></svg>`), "vanjska", x);
  const html = '<body><svg><script src="x">el.innerHTML = o.ime;</script></svg></body>';
  assert.equal(vrsta(html), "kod");
  assert.equal(izdvoji("s.html", html).nove.length, 1);
  assert.ok(analiziraj([{ ime: "s.html", tekst: html }], {}).nalazi.some((n) => n.izraz.includes("o.ime")));
});
