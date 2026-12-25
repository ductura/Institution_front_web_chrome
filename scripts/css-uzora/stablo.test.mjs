import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";

import { Zbirka, ostaciUzora, precaci, primijeniOdstupanja, spari, usporediPokrenute, usporediStabla, uzrociStila } from "./stablo.mjs";
import { ocisti, zakljucak } from "./izvjestaj.mjs";
import { mete } from "./pravila.mjs";
import { posluzi } from "./posluzitelj.mjs";
import { jeNasa, jeRazvojna, pokreni } from "./aplikacija.mjs";
import { izborPreglednika, nadjiOpise, otporan, procitajNaredbu, provjeriOpis, skupniIzlaz } from "./usporedi.mjs";

let broj = 0;
const e = (tekst, dodatno = {}) => ({ broj: `0:${broj++}`, oznaka: "li", id: "", klase: [], tekst, ime: "", atributi: {}, pomak: "0 0", kutija: [0, 0, 10, 10], sazetak: "s", odstupanja: [], djeca: [], potpis: tekst, ...dodatno });

test("pairing keeps the order and leaves the odd one out", () => {
  const parovi = spari([e("a"), e("b"), e("c")], [e("a"), e("c")]);
  assert.deepEqual(parovi.map(([x, y]) => [x?.tekst, y?.tekst]), [["a", "a"], ["b", undefined], ["c", "c"]]);
});

test("elements without a counterpart are reported on both sides, and pairs are returned by number", () => {
  const [a, b] = [e("", { djeca: [e("a"), e("b", { oznaka: "p" })], potpis: "1" }), e("", { djeca: [e("a"), e("x", { oznaka: "h2" })], potpis: "2" })];
  const r = usporediStabla(a, b);
  assert.deepEqual(r.razlike.map((x) => x.svojstvo).sort(), ["nema kod nas", "nema u uzoru"]);
  assert.equal(r.par.get(a.djeca[0].broj), b.djeca[0]);
  assert.equal(r.parova, 2);
});

test("a move of a tenth of a pixel is rounding, half a pixel is a difference", () => {
  const prema = (x) => usporediStabla(e("a"), e("a", { kutija: [x, 0, 10, 10] })).razlike.map((r) => r.vrsta);
  assert.deepEqual(prema(0.1), []);
  assert.deepEqual(prema(0.5), ["polozaj"]);
});

test("an inherited change is kept only where it starts", () => {
  const promjena = { a: { color: "red" }, b: { color: "blue" } };
  const r = uzrociStila([{ uzor: e("a"), nas: e("a"), roditelj: -1, ...promjena }, { uzor: e("b"), nas: e("b"), roditelj: 0, ...promjena }]);
  assert.deepEqual(r.map((x) => x.uzor.tekst), ["a"]);
});

test("started animations are matched by element, and a missing or changed one is named", () => {
  const z = (dodatno) => ({ broj: "0:1", opis: "button.a", odstupanja: [], pseudo: "", vrsta: "transition", ime: "opacity", vrijeme: "200ms ease odgoda 0ms", kadrovi: "", ...dodatno });
  const par = new Map([["0:1", { broj: "0:7" }]]);
  const nase = z({ broj: "0:7", opis: "button.drugo-ime" });
  assert.deepEqual(usporediPokrenute([z()], [nase], par), []);
  assert.match(usporediPokrenute([z()], [{ ...nase, vrijeme: "300ms ease odgoda 0ms" }], par)[0].poslije, /300ms/);
  assert.equal(usporediPokrenute([z()], [], par)[0].poslije, "(ne pokreće se)");
  assert.equal(usporediPokrenute([], [nase], par)[0].prije, "(ne pokreće se)");
  assert.equal(usporediPokrenute([z(), z()], [nase], par).length, 1);
});

test("the same cause on several elements and widths is one line", () => {
  const zbirka = new Zbirka();
  const stil = (svojstvo, uzor) => ({ vrsta: "stil", uzor, nas: null, svojstvo, prije: "8px", poslije: "12px" });
  for (const gdje of ["1440 dark", "400 dark"]) zbirka.dodaj([stil("row-gap", e("a")), stil("column-gap", e("b", { oznaka: "ul" }))], gdje);
  assert.equal(zbirka.broj, 1);
  assert.match(zbirka.redci()[0], /gap: 8px → 12px {2}\[svugdje\]/);
});

test("the places of a difference are listed the same way however they were found", () => {
  const mjesta = ["400 light, promjena širine na 1050", "1440 light smanjeno kretanje, mišem na gumb", "1440 light, mišem na gumb", "1440 dark, pritisak na gumb"];
  const razlika = { vrsta: "stil", uzor: e("a"), nas: null, svojstvo: "opacity", prije: "0.5", poslije: "1" };
  const ispis = (redoslijed) => { const z = new Zbirka(); z.dodaj([], "400 dark"); for (const gdje of redoslijed) z.dodaj([razlika], gdje); return z.redci(); };
  assert.deepEqual(ispis(mjesta.toReversed()), ispis(mjesta));
  assert.match(ispis(mjesta)[0], /\[1440 light, mišem na gumb; .* i još 1\]/);
});

test("an agreed deviation needs a selector match, and used ones are remembered", () => {
  const iskoristeno = new Map();
  const r = [{ vrsta: "stil", uzor: e("a", { odstupanja: [0] }), nas: null, svojstvo: "color" }, { vrsta: "stil", uzor: e("b"), nas: null, svojstvo: "color" }];
  assert.equal(primijeniOdstupanja(r, [{ selektor: "#a", svojstvo: "color", razlog: "r" }], iskoristeno).length, 1);
  assert.deepEqual([...iskoristeno], [[0, [r[0]]]]);
  // Odstupanje bez selektora ne prihvaća ništa, ni kad ga provjera opisa ne bi uhvatila.
  assert.equal(primijeniOdstupanja(r, [{ svojstvo: "*", razlog: "r" }], new Map()).length, 1);
});

test("shortcut keys are read from the scripts", () => {
  assert.deepEqual(precaci([`if(e.key==='Escape')x();if(k.toLowerCase()==="f")y();if(e.key===' ')z();if(key==="nesto drugo")n()`]), [" ", "Escape", "f"]);
  assert.deepEqual(precaci([`if(['ArrowRight','ArrowLeft'].includes(e.key))a();switch(x){case 'Escape':b();case 'nesto':c()}`]), ["ArrowLeft", "ArrowRight", "Escape"]);
});

test("words of the page's own code are not keys", () => {
  assert.deepEqual(precaci([`if(k==='Values'||k==='cell')a();if(['en','hr','evidence'].includes(k))b();if(['a','Delete'].includes(e.key))c();if(e.code==='KeyB')d()`]), ["Delete", "KeyB", "a"]);
});

test("a browser that dies is started again, once for all who notice, and only a few times", async () => {
  let n = 0;
  const novi = () => { const b = { ziv: true, isConnected: () => b.ziv, newContext: async () => b.broj, broj: n++, close: async () => {} }; return b; };
  const pokrenuti = [novi()];
  const p = otporan(pokrenuti[0], async () => { pokrenuti.push(novi()); return pokrenuti.at(-1); }, 2);
  assert.equal(await p.newContext(), 0);
  pokrenuti[0].ziv = false;
  assert.deepEqual(await Promise.all([p.newContext(), p.newContext(), p.newContext()]), [1, 1, 1]);
  for (const b of pokrenuti) b.ziv = false;
  assert.equal(await p.newContext(), 2);
  pokrenuti[2].ziv = false;
  await p.newContext();
  assert.equal(pokrenuti.length, 3);
});

test("demo data is found as whole words, once, at the closest element", () => {
  const vidljivo = [{ opis: "main", tekst: "Rad predala Lana Kovač jučer, ponovljena analiza" }, { opis: "b.ime", tekst: "Lana Kovač" }, { opis: "p", tekst: "Lana Kovačić" }];
  const r = ostaciUzora(vidljivo, ["Lana Kovač", "Ana", "Ivo (mentor)"]);
  assert.equal(r.length, 1);
  assert.match(r[0].poslije, /b\.ime/);
  assert.equal(ostaciUzora([{ opis: "p", tekst: "Lana Kovačić" }], ["Lana Kovač"]).length, 0);
});

test("a description with an unknown field, step or a deviation without a reason is refused", () => {
  const osnova = { uzor: { adresa: "a" }, nas: { adresa: "b" } };
  assert.deepEqual(provjeriOpis(osnova), []);
  assert.match(provjeriOpis({ ...osnova, odstupanja: [{ selektor: "#b", svojstvo: "opacity" }] })[0], /razlog/);
  assert.match(provjeriOpis({ ...osnova, preskoci: [{ selektor: "#b" }] })[0], /razlog/);
  for (const polje of ["odstupanja", "omotaci", "preskoci"]) {
    const x = { selektor: "#b", svojstvo: "opacity", razlog: "r" };
    assert.deepEqual(provjeriOpis({ ...osnova, [polje]: [x] }), []);
    assert.match(provjeriOpis({ ...osnova, [polje]: [{ ...x, razlog: "  " }] })[0], /nedostaje razlog/);
    assert.match(provjeriOpis({ ...osnova, [polje]: [{ ...x, selektor: undefined }] })[0], /nedostaje selektor/);
  }
  for (const selektor of ["*", "body", "html", "html body", "body *", "body > *", "#a, body", ":root", ".zaslon", "main"]) assert.match(provjeriOpis({ ...osnova, korijeni: [["main", ".zaslon"]], odstupanja: [{ selektor, svojstvo: "*", razlog: "r" }] })[0] ?? "", /cijelom korijenu/, selektor);
  assert.deepEqual(provjeriOpis({ ...osnova, odstupanja: [{ selektor: "body .a", svojstvo: "*", razlog: "r" }, { selektor: "body", svojstvo: "color", razlog: "r" }] }), []);
  assert.deepEqual([false, ["Ana Kovač", { selektor: ".ime" }, { datoteka: "x.json" }]].flatMap((probniPodaci) => provjeriOpis({ ...osnova, probniPodaci })), []);
  assert.match(provjeriOpis({ ...osnova, probniPodaci: [] })[0], /probniPodaci/);
  assert.match(provjeriOpis({ ...osnova, sirina: 1 })[0], /nepoznato polje/);
  assert.match(provjeriOpis({ ...osnova, stanja: [{ ime: "x", koraci: [["klikni", "#a"]] }] })[0], /nepoznat korak „klikni”/);
});

test("zero differences is a success only when everything was measured", () => {
  const r = { broj: 0, nedosegnuto: [], pokrivenost: { istrazeno: true, ispitano: 1 }, kombinacija: 1, mjerenja: 1, koraka: 1, parova: 1 };
  assert.equal(zakljucak(r).izlaz, 0);
  assert.equal(zakljucak({ ...r, broj: 2 }).izlaz, 1);
  for (const manjka of [{ nedosegnuto: ["x"] }, { pokrivenost: { istrazeno: false } }, { pokrivenost: { istrazeno: true, ispitano: 0 } }, { broj: null }, ...["kombinacija", "mjerenja", "koraka", "parova"].flatMap((k) => [{ [k]: 0 }, { [k]: null }, { [k]: Number.NaN }])]) {
    const z = zakljucak({ ...r, ...manjka });
    assert.equal(z.izlaz, 3);
    assert.match(z.tekst, /NIJE POTPUNA/);
  }
});

test("a scope or a path that would measure nothing or leave its folder is refused", () => {
  const osnova = { uzor: { adresa: "a" }, nas: { adresa: "b" } };
  for (const lose of [{ sirine: [] }, { teme: [] }, { korijeni: [] }, { najmanje: 0 }, { granice: { kontrola: 0 } }, { granice: { tab: null } }, { probniPodaci: [{ datoteka: "../../tajno.json" }] }, { nas: { adresa: "b", priprema: "../x.mjs" } }, { nas: { adresa: "b", priprema: resolve("/drugdje/x.mjs") } }]) assert.equal(provjeriOpis({ ...osnova, ...lose }).length, 1, JSON.stringify(lose));
  assert.deepEqual(provjeriOpis({ ...osnova, nas: { adresa: "b", priprema: "packages/app/x.mjs" } }), []);
  assert.deepEqual(provjeriOpis({ ...osnova, nas: { adresa: "b", priprema: resolve("/drugdje/x.mjs") } }, resolve("/drugdje")), []);
});

test("all screens: an empty list is not a success and the worst result wins", () => {
  assert.equal(skupniIzlaz([]), 3);
  assert.deepEqual([[0, 0], [0, 3], [3, 1, 0], [0, 2, 3]].map(skupniIzlaz), [0, 3, 1, 2]);
  const mapa = mkdtempSync(join(tmpdir(), "usporedba-"));
  try {
    assert.deepEqual(nadjiOpise(mapa), []);
    for (const p of ["a/x.usporedba.json", "node_modules/y.usporedba.json", ".next/z.usporedba.json", "a/drugo.json"]) { mkdirSync(join(mapa, p, ".."), { recursive: true }); writeFileSync(join(mapa, p), "{}"); }
    assert.deepEqual(nadjiOpise(mapa), [join(mapa, "a", "x.usporedba.json")]);
  } finally { rmSync(mapa, { recursive: true }); }
});

test("the command line refuses what it does not know", () => {
  assert.deepEqual(procitajNaredbu(["a.json", "--sirine", "1440,400", "--sve"]), { putanje: ["a.json"], z: { sirine: "1440,400", sve: true }, greske: [] });
  assert.deepEqual(procitajNaredbu(["--svi", "--preglednik", "firefox"]).greske, []);
  for (const lose of [[], ["a", "b"], ["--svi", "a"], ["a", "--sirina", "1"], ["a", "--sirine"], ["a", "--izvjestaj", "--sve"], ["a", "--preglednik", "opera"], ["a", "--poslova", "0"], ["a", "--sirine", "x"], ["a", "--teme", ","]]) assert.equal(procitajNaredbu(lose).greske.length > 0, true, lose.join(" "));
});

test("the browser is the asked one; only chromium falls back to an installed Chrome or Edge", () => {
  const nema = { zadani: undefined, playwrightov: "/pw", postoji: () => false };
  assert.deepEqual(izborPreglednika("chromium", nema).map((x) => x.channel), ["chrome", "msedge"]);
  assert.deepEqual(izborPreglednika("firefox", nema), []);
  assert.deepEqual(izborPreglednika("webkit", { ...nema, postoji: () => true }), [{}]);
  assert.deepEqual(izborPreglednika("firefox", { ...nema, zadani: "/f" }), [{ executablePath: "/f" }]);
  assert.throws(() => izborPreglednika("opera", nema), /nepoznat/);
});

test("printed lines hold no path of this computer, no query and no login data", () => {
  assert.equal(ocisti("https://ja:tajna@app.example/rad/1?token=abc#x stoji"), "https://app.example/rad/1 stoji");
  assert.doesNotMatch(ocisti(`greška u ${homedir()}/a/b.mjs, C:\\Users\\netko\\c.js i /home/netko/d.js`), /netko|Users|\/home/);
  for (const [prije, poslije] of [["greška file:///srv/netko/x.html tu", "greška …/x.html tu"], ["/data/Ime Prezime/moj rad/uzor.html, commit", "…/uzor.html, commit"], ["C:\\Users\\Ime Prezime\\a b.html stoji", "…/a b.html stoji"], ["file:///C:/Users/netko/x.html", "…/x.html"], ["/workspace/netko/x.mjs:12:3", "…/x.mjs:12:3"], ["u /home/netko", "u …"], ["/srv/a/b.js → /srv/c/d.js", "…/b.js → …/d.js"]]) assert.equal(ocisti(prije), poslije);
  for (const isto of ["polozaj a/b 1/2", "rgb(0 0 0 / 50%) 1 / 2 / 3", "https://app.example/rad/1 stoji", "font 16px/1.5 sans"]) assert.equal(ocisti(isto), isto);
});

test("the element to reach with the mouse is found in every form of a :hover rule", () => {
  for (const [selektor, cilj] of [
    ["tr:hover td", ["tr"]], ["#w:hover #u", ["#w"]], [".a:is(:hover,:focus-visible)>c", [".a:is(*)"]], [".b:not(:hover)", [".b"]], [".c:has(>button:hover) .x", [".c :is(button)"]], ["a:hover::before", ["a"]],
    [":is(tr.x:hover) td", ["*:is(tr.x)"]], [".x:not(:disabled):hover", [".x:not(:disabled)"]], [":is(.a .b:hover,.c) d", ["*:is(.a .b)"]], [".hover\\:x:hover", [".hover\\:x"]], [".a:hover .b:hover, em", [".a", ".a .b"]],
    [":host(:hover) .a", [":host"]], ["li:nth-child(2 of .z:hover)", ["li:is(.z)"]], ["::-webkit-scrollbar-thumb:hover", []], [".a:active", []], [".hovering", []],
  ]) assert.deepEqual(mete(selektor, "hover"), cilj, selektor);
  assert.deepEqual(mete("button:active i", "active"), ["button"]);
});

test("a selector is split in linear time, with quotes, escapes and nested brackets kept whole", () => {
  for (const [selektor, cilj] of [
    [`a[data-x="a]b"]:hover`, [`a[data-x="a]b"]`]], [`a[data-x="a\\"]:hover"] b:hover`, [`a[data-x="a\\"]:hover"] b`]], [`a[x='"']:not([y=")"]):hover i`, [`a[x='"']:not([y=")"])`]],
    [`.a:not(:is(.b:nth-child(2n + 1), :not(:is(.c, .d)))):hover`, [`.a:not(:is(.b:nth-child(2n + 1), :not(:is(.c, .d))))`]],
  ]) assert.deepEqual(mete(selektor, "hover"), cilj, selektor);
  const pocetak = performance.now();
  for (const niz of [`a:hover[${'""'.repeat(20_000)}`, `a:hover[${`"'`.repeat(20_000)}`, `a:hover:not(${"()".repeat(20_000)}`, `a:hover${":x(".repeat(5000)}`, `a:hover${" ".repeat(20_000)}`, `a:hover${"\\".repeat(20_001)}`]) assert.ok(mete(niz, "hover").length > 0, niz.slice(0, 20));
  for (const niz of [`/${"a ".repeat(20_000)}`, `/${"a/".repeat(20_000)}`, `C:\\${"a.".repeat(20_000)}`, `/a/${"b.c ".repeat(10_000)}`]) ocisti(niz);
  assert.ok(performance.now() - pocetak < 5000, `${Math.round(performance.now() - pocetak)} ms`);
});

test("the last line says on which combinations the mouse was tried, without changing the result", () => {
  const r = { broj: 0, nedosegnuto: [], pokrivenost: { istrazeno: true, ispitano: 1 }, kombinacija: 10, mjerenja: 1, koraka: 1, parova: 1, misNa: ["1440 dark", "400 light"] };
  assert.equal(zakljucak(r).izlaz, 0);
  assert.match(zakljucak(r).tekst, /miš iznad kontrola i ostalih elemenata ispitan samo na 1440 dark i 400 light/);
  assert.doesNotMatch(zakljucak({ ...r, kombinacija: 2 }).tekst, /ispitan samo/);
});

test("the server of the original does not follow a link out of its folder", async () => {
  const mapa = mkdtempSync(join(tmpdir(), "usporedba-"));
  let p = null;
  try {
    for (const d of ["uzor/a", "tajno"]) mkdirSync(join(mapa, d), { recursive: true });
    writeFileSync(join(mapa, "uzor/a/x.html"), "uzor"); writeFileSync(join(mapa, "tajno/t.txt"), "tajna");
    // „junction” na Windowsu ne traži posebna prava, a drugdje je obična veza.
    symlinkSync(join(mapa, "tajno"), join(mapa, "uzor/van"), "junction"); symlinkSync(join(mapa, "uzor/a"), join(mapa, "uzor/unutra"), "junction");
    p = await posluzi(join(mapa, "uzor/a/x.html"));
    const stanje = async (put) => (await fetch(new URL(put, p.osnova))).status;
    assert.deepEqual([await stanje("/a/x.html"), await stanje("/unutra/x.html"), await stanje("/van/t.txt")], [200, 200, 404]);
  } finally { await p?.zatvori(); rmSync(mapa, { recursive: true }); }
});

test("an expected answer names one exact request and says why", () => {
  const osnova = { uzor: { adresa: "a" }, nas: { adresa: "b" } };
  const x = { metoda: "GET", putanja: "/api/v1/rad/1/osvrt?v=2", status: 404, razlog: "osvrt nije objavljen" };
  const greske = (...ocekivaniOdgovori) => provjeriOpis({ ...osnova, ocekivaniOdgovori });
  assert.deepEqual(greske(x), []);
  assert.deepEqual(greske(x, { ...x, metoda: "POST" }), []);
  for (const [polje, vrijednosti, uzorak] of [
    ["metoda", [undefined, "*", "get"], /metoda/],
    ["putanja", [undefined, "", "osvrt", "/api/*", "/api/{id}", "//drugi.hr/x", "https://drugi.hr/x"], /točna putanja/],
    ["status", [undefined, "404", 200, 4040], /status/],
    ["razlog", [undefined, "  "], /razlog/],
    ["bilo", [1], /bez polja „bilo”/],
  ]) for (const v of vrijednosti) { const g = greske({ ...x, [polje]: v }); assert.equal(g.length, 1, polje + " " + v); assert.match(g[0], uzorak); }
  assert.match(greske(x, x)[0], /samo jedan unos/);
  assert.match(provjeriOpis({ ...osnova, ocekivaniOdgovori: x })[0], /potreban je popis/);
  assert.equal(greske(null).length, 4);
});

test("our app is built and started for a path of its own, and a development server is recognised", () => {
  for (const x of ["/aplikacija", "/aplikacija/student?a=1", "/aplikacija#b"]) assert.ok(jeNasa(x), x);
  for (const x of ["/aplikacijax", "/home/aplikacija/a.html", "http://127.0.0.1:5191/aplikacija/"]) assert.ok(!jeNasa(x), x);
  for (const x of ["ws://127.0.0.1:5173/aplikacija/_next/hmr?id=a", "ws://127.0.0.1:5173/_next/webpack-hmr", "http://127.0.0.1:5174/@vite/client"]) assert.ok(jeRazvojna(x), x);
  for (const x of ["http://127.0.0.1:5191/aplikacija/_next/static/chunks/turbopack-3uvq.js", "wss://a.hr/api/v1/hmr"]) assert.ok(!jeRazvojna(x), x);
  assert.deepEqual(procitajNaredbu(["a.usporedba.json", "--bez-izgradnje"]), { putanje: ["a.usporedba.json"], z: { "bez-izgradnje": true }, greske: [] });
});

test("a description may not point at a module's class, whose name a finished build shortens", () => {
  const opis = (selektor) => ({ uzor: { adresa: "a.html" }, nas: { adresa: "/aplikacija" }, odstupanja: [{ selektor, svojstvo: "pokret", razlog: "r" }] });
  for (const x of ["[class*=RouteLoading]", ".a, [ class ^= 'Forms-module' ]", "[class~=x]"]) assert.match(provjeriOpis(opis(x))[0] ?? "", /gotovoj izgradnji/, x);
  assert.deepEqual(provjeriOpis(opis("[aria-busy=true], [data-ulaz], .fr-logo")), []);
  const par = (uzor, nas) => ({ uzor: { adresa: "a.html", cekaj: uzor }, nas: { adresa: "/aplikacija", cekaj: nas }, korijeni: [[uzor, nas]], stanja: [{ ime: "a", koraci: [["klik", uzor]], koraciNas: [["klik", nas]] }] });
  assert.equal(provjeriOpis(par(".a", "[class*=Reader]")).length, 3, "cekaj, korijeni and koraciNas on our side");
  assert.deepEqual(provjeriOpis(par("[class*=reader]", "[data-citac]")), [], "the original's classes are stable");
});

test("a stopped program takes its children with it", async () => {
  const dijete = "setInterval(()=>{},1000)";
  const { p, zatvori } = pokreni(["-e", `const c=require("node:child_process").spawn(process.execPath,["-e",${JSON.stringify(dijete)}]);console.log(c.pid);${dijete}`], { stdio: ["ignore", "pipe", "inherit"] });
  const pid = Number(await new Promise((r) => { p.stdout.once("data", (x) => { r(String(x)); }); }));
  const zivi = () => { try { process.kill(pid, 0); return !existsSync(`/proc/${pid}/status`) || !/^State:\s+Z/m.test(readFileSync(`/proc/${pid}/status`, "utf8")); } catch { return false; } };
  try { assert.ok(zivi()); } finally { zatvori(); }
  for (const kraj = Date.now() + 5000; zivi() && Date.now() < kraj;) await new Promise((r) => { setTimeout(r, 50); });
  assert.ok(!zivi());
});
