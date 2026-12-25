import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { slozi } from "./slozi.mjs";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const javno = join(repo, "packages/app/public/studio60");
const { izlaz, greske } = slozi();
const tekst = (ime) => izlaz.get(ime).toString("utf8");

test("izvornici prototipa su bajt po bajt kao u IZVOR.json", () => {
  assert.deepEqual(greske, []);
});

test("izlaz u studio60 je svjež, pa se ništa ne uređuje ručno", () => {
  for (const [ime, sadrzaj] of izlaz) {
    const putanja = join(javno, ime);
    assert.ok(existsSync(putanja), `${ime} nedostaje; pokreni node scripts/studio-nastavnik/slozi.mjs`);
    assert.ok(readFileSync(putanja).equals(Buffer.isBuffer(sadrzaj) ? sadrzaj : Buffer.from(sadrzaj, "utf8")), `${ime} nije svjež`);
  }
});

test("prototipov stil i znak ostaju bez izmjene, bez obojene lijeve crte i bez točke u sredini", () => {
  const izvor = (ime) => readFileSync(join(repo, "docs/uzori/studio-nastavnik", ime));
  assert.ok(izlaz.get("studio-nastavnik.css").equals(izvor("studio-nastavnik.css")));
  assert.ok(izlaz.get("znak.svg").equals(izvor("znak.svg")));
  for (const ime of ["studio-nastavnik.css", "studio-nastavnik-odstupanja.css", "studio.html"]) {
    assert.ok(!tekst(ime).includes("·"), `${ime} sadrži „·”`);
    assert.ok(!/border-left\s*:\s*(?!0\b|none)/.test(tekst(ime)), `${ime} ima lijevu crtu`);
  }
});

test("skripta nema prototipov host, neumetnute skripte, style= ni onclick=", () => {
  const js = tekst("studio-nastavnik.js");
  for (const zabranjeno of ["parent.postMessage", "D.host =", "D.boot()", "<script", 'style="', "style='", /\bon[a-z]+\s*=/, "localStorage"]) {
    assert.ok(typeof zabranjeno === "string" ? !js.includes(zabranjeno) : !zabranjeno.test(js.replace(/addEventListener|MutationObserver/g, "")), `studio-nastavnik.js sadrži ${zabranjeno}`);
  }
  // Svaki ${...} u predlošku je pregledan: podaci rada (naslov, citat, odlomak, poglavlje, ID) idu samo kroz h(),
  // a nastavak.heading i ovdje.text ulaze kao argument opis koji redak() propušta kroz h(). Novi izraz traži novi pregled.
  const izrazi = [];
  for (let i = js.indexOf("${"); i >= 0; i = js.indexOf("${", i)) {
    let dubina = 1, k = i + 2;
    while (k < js.length && dubina) { dubina += js[k] === "{" ? 1 : js[k] === "}" ? -1 : 0; k++; }
    izrazi.push(js.slice(i + 2, k - 1));
    i = k;
  }
  const podaci = izrazi.filter((x) => /oznaka|nastavak|ovdje|blok|opis|title|\bt\.|\bg\b|\bid\b|sources/.test(x) && !/^(h\(|icon\()/.test(x.trim()));
  assert.deepEqual(podaci, [
    "t.id",
    "blok ? ` data-on-selection data-dblock=\"${h(blok)}\"` : ''",
    "oznaka.length > 260 ? '…' : ''",
    "zaOznaku(oznaka).map(id => redak(id, ovdje?.id)).join('')",
    "nastavak.heading",
    "izvora(c.sources.length)",
    "ovdje.text.slice(0, 70).replace(/\\s+\\S*$/, '')",
    "oznaka ? 'Što želiš s ovim dijelom?' : 'Što želiš provjeriti?'",
    "groups.map(([g, , sub]) => `<section><h3>${h(g)}</h3>${sub.map(([id, t, ic, opis]) => `<button type=\"button\" data-dgo=\"${id}\" title=\"${h(opis)}\">${icon(ic, 16)}<span>${h(t)}</span></button>`).join('')}</section>`).join('')",
  ]);
});

test("studio.html ima iste uvjete kao review.html: bez umetnutog koda, svi dijelovi postoje, host iza alata", () => {
  const html = tekst("studio.html");
  assert.ok(!/<script(?![^>]*\bsrc=)/.test(html), "umetnuta skripta");
  assert.ok(!/\sstyle=|\sonclick=|\son[a-z]+=/.test(html));
  const skripte = [...html.matchAll(/<script[^>]*\bsrc="\.\/([^"]+)"/g)].map((m) => m[1]);
  for (const ime of [...skripte, ...[...html.matchAll(/<link[^>]*href="\.\/([^"]+)"/g)].map((m) => m[1])]) {
    assert.ok(existsSync(join(javno, ime)) || izlaz.has(ime), `${ime} ne postoji u studio60`);
  }
  const red = (ime) => skripte.indexOf(ime);
  assert.ok(red("studio/worktable.js") > -1 && red("studio-nastavnik.js") > red("studio/worktable.js"));
  assert.ok(red("studio/live-host.js") > red("studio-nastavnik.js"), "live-host.js mora doći iza registracije početne");
  assert.ok(!skripte.includes("studio/home.js") && !skripte.includes("studio/host.js"), "stari host i početna ne smiju biti učitani");
  assert.match(html, /<script crossorigin="anonymous" defer data-studio-script src="\.\/studio\/sources\.js">/);
});

test("svijetla tema iz #2914: doslovne vrijednosti jednake su tokenima aplikacije", () => {
  const tokeni = readFileSync(join(repo, "packages/ui/src/tokens/tokens.css"), "utf8");
  const svijetla = tokeni.slice(tokeni.indexOf(':root[data-theme="light"] {\n  --cta-fill:'));
  const token = (ime) => new RegExp(`${ime}:\\s*(#[0-9a-f]+)`, "i").exec(svijetla)?.[1].toLowerCase();
  const odstupanja = tekst("studio-nastavnik-odstupanja.css");
  assert.ok(odstupanja.includes(`--btn:${token("--cta-fill")};`));
  assert.ok(odstupanja.includes(`--btn-hover:${token("--cta-fill-hover")};`));
  assert.ok(odstupanja.includes(`--btn-text:${token("--cta-fill-ink")}`));
  assert.ok(/--fw-heading:\s*560/.test(svijetla) && odstupanja.includes("font-weight:560"));
  // Tamna tema ostaje kao u prototipu: sva pravila su samo za svijetlu.
  for (const pravilo of odstupanja.replace(/\/\*[\s\S]*?\*\//g, "").split("}").filter((p) => p.trim())) {
    // Izbornik „Više” (.su-glava) je razmještaj, ne tema; sve ostalo je samo za svijetlu temu.
    assert.ok(/^(:root\[data-theme=light\]|\.d30 \.su-glava )/.test(pravilo.trim()), `pravilo nije samo za svijetlu temu: ${pravilo.trim().slice(0, 60)}`);
  }
});
