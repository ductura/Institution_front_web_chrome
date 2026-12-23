import assert from "node:assert/strict";
import { test } from "node:test";

import { izdvoji, samoTijelo, zaIzdvojiti } from "./izdvoji.mjs";

const SVG = Buffer.from("<svg/>").toString("base64");
const STRANICA = `<html><head><style>.a{background:url(data:image/svg+xml;base64,${SVG})}</style></head><body class="x"><!-- <script>ne</script> --><img src="data:image/svg+xml;base64,${SVG}"><script>f("$&");</script></body></html>`;

test("umetnuti stil, skripta i data: postaju datoteke istog sadržaja", () => {
  const { tekst, nove } = izdvoji("p/s.html", STRANICA);
  const po = Object.fromEntries(nove.map((n) => [n.rel, n.bajtovi.toString()]));
  const slika = Object.keys(po).find((k) => k.endsWith(".svg"));
  assert.equal(po[slika], "<svg/>");
  assert.equal(po["p/s.skripta-1.js"], 'f("$&");');
  assert.equal(po["p/s.stil-1.css"], `.a{background:url(${slika.slice(2)})}`);
  assert.equal(nove.length, 3);
  assert.match(tekst, /<script src="s\.skripta-1\.js"><\/script>/);
  assert.match(tekst, /<!-- <script>ne<\/script> -->/);
  assert.ok(!tekst.includes("data:"));
});

test("skripta s podacima i vanjska skripta ostaju; defer se odbija", () => {
  const html = '<script type="application/json">{}</script><script src="a.js"></script>';
  assert.deepEqual(izdvoji("s.html", html), { tekst: html, nove: [], opis: [] });
  assert.equal(zaIzdvojiti("s.html", html), false);
  assert.throws(() => izdvoji("s.html", "<script defer>f()</script>"), /defer/);
});

test("samo <body>, bez skripti", () => {
  assert.equal(samoTijelo('<body class="x">\n<p>a</p>\n<script src="a.js"></script>\n</body>'), "<p>a</p>\n");
  assert.throws(() => samoTijelo("<p>a</p>"), /nema <body>/);
});
