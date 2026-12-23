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
