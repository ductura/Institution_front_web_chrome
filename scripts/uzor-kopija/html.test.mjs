import assert from "node:assert/strict";
import { test } from "node:test";

import { blokovi, zamijeniBlokove } from "./html.mjs";
import { izdvoji, samoTijelo } from "./izdvoji.mjs";
import { analiziraj } from "./mjesta.mjs";

const kratko = (html) => blokovi(html).map((b) => [b.vrsta, b.atributi, b.tijelo]);

test("blokovi se omeđuju kao u pregledniku", () => {
  assert.deepEqual(kratko("<script>a</script ><STYLE media=\"x\">b</Style\n>"), [["script", "", "a"], ["style", ' media="x"', "b"]]);
  assert.deepEqual(kratko('<script data-a="1>2">a</script bla>'), [["script", ' data-a="1>2"', "a"]]);
  assert.deepEqual(kratko("<!-- <script>ne</script>\nda --><p></p><!-- b --!><script>c</script>"), [["komentar", "", " <script>ne</script>\nda "], ["komentar", "", " b "], ["script", "", "c"]]);
  assert.deepEqual(kratko('<script>s = "<!-- </scripts>"</script>'), [["script", "", 's = "<!-- </scripts>"']]);
  assert.deepEqual(kratko("<p>a</p><script>bez kraja"), [["script", "", "bez kraja"]]);
  assert.deepEqual(kratko("<scripta></scripta><styles>"), []);
  assert.equal(zamijeniBlokove("a<!--x-->b<script>c</script>d", (b) => (b.vrsta === "script" ? "$&" : undefined)), "a<!--x-->b$&d");
});

test("skripta s neobičnim završetkom ne promakne ni izdvajanju, ni tijelu, ni analizi", () => {
  const html = '<body><p>a</p><script>el.innerHTML = o.ime;</script >\n<p>b</p></body>';
  assert.deepEqual(izdvoji("s.html", html).nove.map((n) => n.bajtovi.toString()), ["el.innerHTML = o.ime;"]);
  assert.equal(samoTijelo(html), "<p>a</p><p>b</p>\n");
  assert.ok(analiziraj([{ ime: "s.html", tekst: html }], {}).nalazi.some((n) => n.izraz.includes("o.ime")));
  // Dva komada koja tek nakon uklanjanja skripte postaju nova skripta.
  assert.throws(() => samoTijelo("<body><scr<script>x</script>ipt>zlo</script></body>"), /ostala skripta/);
});
