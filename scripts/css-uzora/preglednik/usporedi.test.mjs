// Traži preglednik; pokreće se s `pnpm test:uzor-usporedba`, a ne u `test:helpers`. Bez preglednika pada, ne preskače se.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";

import { Mapa, ispis, zakljucak } from "../izvjestaj.mjs";
import { pokreniPreglednik, usporedi } from "../usporedi.mjs";

const STRANICA = `<!doctype html><html lang="hr"><head><style>
:root{--ink:#111}:root[data-theme=dark]{--ink:#eee}
body{margin:0;color:var(--ink);font:16px/1.5 sans-serif}
.traka{display:flex;gap:8px;padding:12px}
.traka button{padding:4px 10px;border:1px solid;transition:opacity .2s}
.traka button:hover{opacity:.6}
.znak{animation:ulaz .3s ease both}
.znak::before{content:"•";color:red}
@keyframes ulaz{from{opacity:0}to{opacity:1}}
@media(prefers-reduced-motion:reduce){.znak{animation:none}}
@media(max-width:500px){.traka{padding:4px}}
</style></head><body><div class="traka"><button id="a">Prvi</button><button id="b">Drugi</button><button id="c">Treći</button></div>
<p class="znak">Tekst <b>rada</b></p><dialog id="d"><p>Prozor</p></dialog>
<script>document.querySelector("#a").onclick=()=>document.querySelector("#d").showModal()</script></body></html>`;

/** Stranica s ponašanjem koje se samo iz početnog stanja ne vidi. */
const PONASANJE = `<!doctype html><html lang="hr"><head><style>
body{margin:0;font:16px/1.5 sans-serif}button{padding:6px 12px;transition:background-color .15s}button:hover{background:#ddd}
#izbornik{position:absolute;top:60px;border:1px solid}#izbornik button:focus{outline:3px solid blue}
#poruka{position:fixed;bottom:0}.dugo{height:1500px}
</style></head><body><button id="otvori" aria-expanded="false">Izbornik</button><button id="skok">Skoči</button><input id="trazi" aria-label="Traži">
<div id="izbornik" hidden><button id="uredi">Uredi</button><button id="obrisi">Obriši</button></div><ul id="popis"><li>radnja</li><li>pero</li></ul>
<p>Ovo je dovoljno dugačak odlomak da se u njemu može označiti tekst i na njega kliknuti.</p><div id="poruka"></div><div class="dugo"></div>
<script>
const q=(s)=>document.querySelector(s);let toast;
const zatvori=()=>{q("#izbornik").hidden=true;q("#otvori").setAttribute("aria-expanded","false");q("#otvori").focus()};
q("#otvori").onclick=()=>{q("#izbornik").hidden=false;q("#otvori").setAttribute("aria-expanded","true");q("#uredi").focus()};
addEventListener("keydown",(e)=>{if(e.key==="Escape"&&!q("#izbornik").hidden)zatvori();if(e.key==="k"&&e.ctrlKey)q("#trazi").focus()});
q("#obrisi").onclick=()=>{zatvori();q("#poruka").textContent="Obrisano";clearTimeout(toast);toast=setTimeout(()=>{q("#poruka").textContent=""},3000)};
q("#skok").onclick=()=>q("#skok").animate([{transform:"translateY(0)"},{transform:"translateY(-9px)"}],{duration:240,easing:"ease-out"});
q("#trazi").oninput=()=>{for(const l of document.querySelectorAll("#popis li"))l.hidden=!l.textContent.includes(q("#trazi").value)};
</script></body></html>`;

let mapa;
let preglednik;
before(async () => { mapa = mkdtempSync(join(tmpdir(), "usporedba-")); preglednik = await pokreniPreglednik(); });
after(async () => { await preglednik?.close(); rmSync(mapa, { recursive: true, force: true }); });

let redni = 0;
async function prema(promijeni, dodatno = {}, stranica = STRANICA, alat = {}) {
  const broj = redni++;
  const [uzor, nas] = [join(mapa, `uzor${broj}.html`), join(mapa, `nas${broj}.html`)];
  writeFileSync(uzor, stranica);
  writeFileSync(nas, promijeni(stranica));
  return usporedi({ uzor: { adresa: uzor }, nas: { adresa: nas }, sirine: [1050, 400], istrazi: false, najmanje: 3, probniPodaci: false, ...dodatno }, { preglednik, ...alat });
}
const zamijeni = (a, b) => (t) => { assert.ok(t.includes(a), a); return t.replace(a, b); };
const istrazeno = (promijeni) => prema(promijeni, { sirine: [1050], teme: ["light"], istrazi: true }, PONASANJE);
const ima = (r, uzorak) => assert.ok(r.redci.some((x) => uzorak.test(x)), `${uzorak}\n${r.redci.join("\n")}`);
const jedan = (r, uzorak) => { assert.equal(r.broj, 1, r.redci.join("\n")); assert.match(r.redci[0], uzorak); };

const stanja = [{ ime: "miš", koraci: [["mis", "#b"]] }, { ime: "prozor", koraci: [["klik", "#a"], ["tipka", "Escape"]] }];

test("the original against itself has no differences in any state, every time", async () => {
  for (let i = 0; i < 3; i++) {
    const r = await prema((t) => t, { stanja, istrazi: true });
    assert.deepEqual([r.redci, r.nedosegnuto], [[], []]);
    assert.ok(r.parova > 100);
    assert.equal(zakljucak(r).izlaz, 0);
  }
});

test("a changed colour is one line, not one line per descendant", async () => {
  jedan(await prema(zamijeni("--ink:#111", "--ink:#222")), /color: rgb\(17, 17, 17\) → rgb\(34, 34, 34\)/);
  jedan(await prema(zamijeni("color:red", "color:blue")), /::before color: rgb\(255, 0, 0\) → rgb\(0, 0, 255\)/);
});

test("a changed spacing is reported with the elements it moves", async () => {
  const r = await prema(zamijeni("gap:8px", "gap:12px"));
  ima(r, /gap: 8px → 12px/);
  ima(r, /^polozaj.*button#b/);
  assert.equal(r.broj, 2, r.redci.join("\n"));
});

test("animation duration, easing, keyframes, transition and hover are compared", async () => {
  jedan(await prema(zamijeni("ulaz .3s", "ulaz .4s")), /animation-duration: 0\.3s → 0\.4s/);
  jedan(await prema(zamijeni(".3s ease", ".3s linear")), /animation-timing-function: ease → linear/);
  jedan(await prema(zamijeni("from{opacity:0}", "from{opacity:.2}")), /@keyframes ulaz/);
  jedan(await prema(zamijeni("opacity .2s", "opacity .5s"), { stanja }), /transition-duration: 0\.2s → 0\.5s/);
  jedan(await prema(zamijeni("opacity:.6}", "opacity:.7}"), { stanja: stanja.slice(0, 1) }), /opacity: 0\.6 → 0\.7 .*miš/);
});

test("a hover the browser noticed on one side only is not a difference, a transition our screen really lacks is", async () => {
  const stranica = `<!doctype html><html lang="hr"><head><style>button{display:block;height:40px;transition:opacity .2s,color .3s}button:hover{opacity:.5}.on{color:red}</style></head><body><p>Uvod</p><button id="a">Prvi</button><button id="b">Drugi</button><button id="c">Treći</button><p>Kraj</p>
<script>const a=document.querySelector("#a"),b=document.querySelector("#b");a.onclick=()=>{b.classList.add("on");PRVO}</script></body></html>`;
  const uvjeti = { sirine: [400], teme: ["light"], stanja: [{ ime: "klik", koraci: [["klik", "#a"]] }] };
  // Naš gumb na tren (jedan kadar) nije pod pokazivačem; krajnje je stanje isto.
  const treptaj = 'a.style.marginTop="200px";const s=window.__uzor.raf;s(()=>s(()=>s(()=>{a.style.marginTop="";a.removeAttribute("style")})))';
  const isto = await prema((t) => t.replace("/*PRVO*/", treptaj), uvjeti, stranica.replace("PRVO", "/*PRVO*/"));
  assert.deepEqual(isto.redci.filter((x) => x.startsWith("pokret")), [], isto.redci.join("\n"));
  ima(await prema(zamijeni('b.classList.add("on")', 'b.style.transition="none";b.classList.add("on");b.offsetWidth;b.removeAttribute("style")'), uvjeti, stranica.replace("PRVO", "")), /pokret .*button#b.*transition color: 300ms ease odgoda 0ms → \(ne pokreće se\)/);
});

test("a missing reduced-motion rule is reported", async () => {
  const r = await prema(zamijeni("{.znak{animation:none}}", "{}"));
  assert.ok(r.broj > 0);
  assert.ok(r.redci.every((x) => x.includes("smanjeno kretanje")), r.redci.join("\n"));
});

test("a missing button is a difference, and so is one that appears only with us", async () => {
  ima(await prema(zamijeni('<button id="c">Treći</button>', "")), /nema kod nas: button#c „Treći”/);
  ima(await prema(zamijeni('<button id="c">', '<button id="x">Novi</button><button id="c">')), /nema u uzoru: button#x „Novi”/);
});

test("a step that does nothing with us is one line, and a step that cannot be made on the original is not a success", async () => {
  jedan(await prema(zamijeni("showModal()", "blur()"), { stanja: stanja.slice(1) }), /ponašanje .*klik #a: mijenja zaslon → ne mijenja ništa/);
  const r = await prema((t) => t, { stanja: [{ ime: "nema ga", koraci: [["klik", "#nema"]] }], sirine: [400], teme: ["light"] });
  assert.match(r.nedosegnuto[0], /nema ga: korak klik na uzoru/);
  assert.notEqual(zakljucak(r).izlaz, 0);
});

test("a page that fails to load, an empty page and a root that is never found are never a success", async () => {
  const uvjeti = { sirine: [400], teme: ["light"] };
  const nema = await usporedi({ uzor: { adresa: join(mapa, "nema.html") }, nas: { adresa: join(mapa, "nema.html") }, istrazi: false, probniPodaci: false, ...uvjeti }, { preglednik });
  assert.equal(zakljucak(nema).izlaz, 3);
  assert.match(nema.nedosegnuto.join("\n"), /uzor se nije otvorio/);
  const prazna = await prema(() => "<!doctype html><body></body>", { ...uvjeti, najmanje: 30 }, "<!doctype html><body></body>");
  assert.match(prazna.nedosegnuto.join("\n"), /uspoređeno je premalo/);
  const korijen = await prema((t) => t, { ...uvjeti, korijeni: [["body", "body"], [".nema", ".nema"]] });
  assert.match(korijen.nedosegnuto.join("\n"), /korijen „\.nema” nije nađen/);
  assert.equal(zakljucak(korijen).izlaz, 3);
});

test("two equal empty pages, no controls or a reached limit are unchecked, not equal", async () => {
  const uvjeti = { sirine: [400], teme: ["light"], istrazi: true };
  const isti = (stranica, dodatno = {}) => prema((t) => t, { ...uvjeti, ...dodatno }, stranica);
  const red = (n) => `<!doctype html><html lang="hr"><body><h1>Popis</h1><p>Uvod</p>${Array.from({ length: n }, (_, i) => `<button class="r" data-n="${i}">Redak ${i}</button>`).join("")}<script>document.body.onclick=(e)=>{if(e.target.dataset.n)document.querySelector("p").textContent="Otvoren "+e.target.dataset.n}</script></body></html>`;
  assert.equal(zakljucak(await isti("<!doctype html><html lang=hr><body></body></html>", { najmanje: 1 })).izlaz, 3);
  const bezKontrola = zakljucak(await isti("<!doctype html><html lang=hr><body><h1>Naslov</h1><p>Prvi</p><p>Drugi</p></body></html>"));
  assert.equal(bezKontrola.izlaz, 3);
  assert.match(bezKontrola.tekst, /ispitanih kontrola/);
  const granica = await isti(red(4), { granice: { kontrola: 2 } });
  assert.match(granica.nedosegnuto.join("\n"), /stalo na granici: 2 kontrola/);
  assert.equal(zakljucak(granica).izlaz, 3);
  // Kvar samo na jednom od mnogo jednakih redaka: uzorak bi ga preskočio.
  const kvar = await prema(zamijeni("if(e.target.dataset.n)", "if(e.target.dataset.n&&e.target.dataset.n!=='10')"), uvjeti, red(12));
  jedan(kvar, /ponašanje .*klik: mijenja zaslon → ne mijenja ništa .*Redak 10/);
  assert.equal(kvar.pokrivenost.samoKlik, 8);
});

test("the report folder holds the proof and a picture for each cause, without paths of this computer", async () => {
  const odrediste = join(mapa, "izvjestaj");
  const slike = new Mapa(odrediste, preglednik);
  const r = await prema(zamijeni("gap:8px", "gap:12px"), { sirine: [400], teme: ["light"] }, STRANICA, { mapa: slike });
  slike.zavrsi(ispis(r).redci);
  const popis = readdirSync(odrediste);
  assert.ok(popis.includes("01.png") && popis.includes("izvjestaj.txt"), popis.join());
  const tekst = readFileSync(join(odrediste, "izvjestaj.txt"), "utf8");
  assert.match(tekst, /gap: 8px → 12px/);
  assert.ok(!tekst.includes(mapa) && !tekst.includes(tmpdir()), tekst);
  assert.match(r.porijeklo.uzor, /sha256 posluženih datoteka [0-9a-f]{64}/);
  assert.match(r.porijeklo.nas, /commit nije poznat/);
});

test("discovery finds states nobody listed and is stable", async () => {
  const [a, b] = [await istrazeno((t) => t), await istrazeno((t) => t)];
  assert.deepEqual([a.redci, a.nedosegnuto], [[], []]);
  // Svako pokretanje u testu ima svoju datoteku, pa se ime skripte ne uspoređuje.
  const bezImena = (p) => ({ ...p, skripte: p.skripte.map(({ skripta: _, ...x }) => x) });
  assert.deepEqual(bezImena(a.pokrivenost), bezImena(b.pokrivenost));
  assert.equal(a.koraka, b.koraka);
  assert.deepEqual(a.pokrivenost.skripte.flatMap((x) => x.neizvedene), []);
  assert.ok(a.pokrivenost.ispitano >= 5 && a.pokrivenost.stanja >= 3 && a.pokrivenost.tipke.includes("Control+k"), JSON.stringify(a.pokrivenost));
});

test("a browser that dies in the middle leaves neither a difference nor a gap", async () => {
  const krhki = await pokreniPreglednik();
  let palo = false;
  const pad = setTimeout(() => { palo = true; krhki.close(); }, 5000);
  try {
    const r = await prema((t) => t, { sirine: [1050, 400], teme: ["light"], istrazi: true }, PONASANJE, { preglednik: krhki });
    assert.ok(palo, "usporedba je završila prije pada");
    assert.deepEqual([r.redci, r.nedosegnuto], [[], []]);
  } finally { clearTimeout(pad); await krhki.close(); }
});

test("discovery catches a removed handler, a broken Esc, a wrong focus, a changed toast and a changed script animation", async () => {
  jedan(await istrazeno(zamijeni('q("#obrisi").onclick', "q('#obrisi').onfoo")), /ponašanje button#obrisi.*klik: mijenja zaslon → ne mijenja ništa/);
  ima(await istrazeno(zamijeni('e.key==="Escape"', 'e.key==="Esc"')), /ponašanje .*Esc.*: mijenja zaslon → ne mijenja ništa/);
  ima(await istrazeno(zamijeni('q("#uredi").focus()', 'q("#obrisi").focus()')), /fokus .*button#uredi „Uredi” → button#obrisi „Obriši”/);
  ima(await istrazeno(zamijeni("},3000)", "},9000)")), /ponašanje .*5 s poslije: mijenja zaslon → ne mijenja ništa/);
  jedan(await istrazeno(zamijeni("duration:240", "duration:300")), /pokret .*button#skok.*skripta: 240ms ease-out .* → 300ms ease-out/);
  ima(await istrazeno(zamijeni("!l.textContent.includes(", "l.textContent.includes(")), /hidden|upis u input#trazi/);
});

test("random ids and values are the same on both sides, and still differ from each other", async () => {
  const stranica = '<!doctype html><html lang="hr"><body><h1>Oznake</h1><p id="p"></p><p id="r"></p><script>const u=[crypto.randomUUID(),crypto.randomUUID(),...crypto.getRandomValues(new Uint32Array(2)),Math.random()];document.querySelector("#p").textContent=u.join(" ");document.querySelector("#r").textContent=new Set(u).size===5&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(u[0])?"u redu":"ponavlja se"</script></body></html>';
  const uvjeti = { sirine: [400], teme: ["light"] };
  assert.deepEqual((await prema((t) => t, uvjeti, stranica)).redci, []);
  // Naša strana piše stalan tekst, pa razlika postoji samo ako su brojevi neispravni ili se ponavljaju.
  assert.deepEqual((await prema((t) => t.replace(/new Set\(u\).*"ponavlja se"/, '"u redu"'), uvjeti, stranica)).redci, []);
});

/** Tablica bez ijedne radnje na retku: miš mijenja samo izgled. Gumb je tu da istraživanje ima barem jednu kontrolu. */
const TABLICA = `<!doctype html><html lang="hr"><head><style>
body{margin:0;font:16px/1.5 sans-serif}td{padding:6px 20px}button{padding:6px}
/*A*/
</style></head><body><h1>Radovi</h1><button id="g">Gumb</button><label for="polje" class="oznaka">Naziv</label><div class="polje"><input id="polje"><i>pomoć</i></div>
<table><tbody>${Array.from({ length: 12 }, (_, i) => `<tr><td>Rad ${i}</td><td>predan</td></tr>`).join("")}</tbody></table><p>Kratko</p><div id="w">Okvir <b id="u">u okviru</b></div></body></html>`;
const pravilo = (css) => (t) => t.replace("/*A*/", css);
const miseva = (nase, uzor) => prema((t) => t.replace(uzor, nase), { sirine: [1050], teme: ["light"], istrazi: true }, pravilo(uzor)(TABLICA));

test("a hover on an element that is no control is measured, whichever side has the rule", async () => {
  const uzor = "tr:hover td{background:#eee} @media(hover:hover){p:hover{color:red}} @supports(color:red){@layer x{#w:hover #u{color:blue}}}";
  const isto = await miseva(uzor, uzor);
  assert.deepEqual([isto.redci, isto.nedosegnuto, zakljucak(isto).izlaz], [[], [], 0]);
  // Uzorak od 4 od 12 redaka, odlomak i okvir; ostalih 8 redaka navedeno je kao uzorkom izostavljeno.
  assert.deepEqual([isto.pokrivenost.prelazaka, isto.pokrivenost.prelaziUzorkom], [6, 8]);
  for (const [nase, uzorak] of [
    [uzor.replace("tr:hover td{background:#eee}", ""), /background-color: rgb\(238, 238, 238\) → rgba\(0, 0, 0, 0\).*mišem na tr/],
    [uzor.replace("p:hover{color:red}", ""), /color: rgb\(255, 0, 0\) → .*mišem na p/],
    [uzor.replace("color:blue", "color:green"), /color: rgb\(0, 0, 255\) → rgb\(0, 128, 0\).*mišem na div#w/],
    [`${uzor} tr:nth-child(10):hover td{color:red}`, /color: .* → rgb\(255, 0, 0\).*Rad 9/],
    [`${uzor} h1:hover{color:red}`, /color: .* → rgb\(255, 0, 0\).*mišem na h1/],
  ]) { const r = await miseva(nase, uzor); ima(r, uzorak); assert.equal(zakljucak(r).izlaz, 1); }
});

test("an element that hover changes but the mouse cannot reach is unmeasured, not equal", async () => {
  const r = await miseva("p{visibility:hidden}p:hover{color:red}", "p{visibility:hidden}p:hover{color:red}");
  assert.match(r.nedosegnuto.join("\n"), /prelazak mišem preko p „Kratko”: nije vidljiv/);
  assert.equal(zakljucak(r).izlaz, 3);
});

test("the pressed look and what focus does around the field are compared", async () => {
  const uzor = "button:active{color:red} p:active{color:red} .polje:focus-within i{color:red} #g:focus-visible+.oznaka{color:red}";
  const isto = await miseva(uzor, uzor);
  assert.deepEqual([isto.redci, isto.nedosegnuto], [[], []]);
  ima(await miseva(uzor.replace("button:active{color:red}", ""), uzor), /color: rgb\(255, 0, 0\) → .*pritisak na button#g/);
  ima(await miseva(uzor.replace("p:active{color:red}", ""), uzor), /color: rgb\(255, 0, 0\) → .*pritisak na p/);
  ima(await miseva(uzor.replace(".polje:focus-within i{color:red}", ""), uzor), /color: rgb\(255, 0, 0\) → /);
  // Klik mišem ne daje :focus-visible, pa susjedni natpis mijenja tek Tab.
  jedan(await miseva(uzor.replace("#g:focus-visible+.oznaka{color:red}", ""), uzor), /label\.oznaka.*color: rgb\(255, 0, 0\) → .*tipka Tab/);
  ima(await miseva(`${uzor} .polje:focus-within{outline:3px solid red}`, uzor), /div\.polje +outline-style: none → solid/);
});

test("something that opens outside the named roots is said, and does not pass as equal", async () => {
  const uvjeti = { sirine: [1050], teme: ["light"], korijeni: [[".traka", ".traka"]], najmanje: 3, istrazi: true };
  const r = await prema(zamijeni("<p>Prozor", '<p style="color:red">Prozor'), uvjeti);
  assert.match(r.nedosegnuto.join("\n"), /kod nas se izvan korijena pojavljuje dialog#d/);
  // Boja u prozoru vidi se i na slici, a bez nje bi ishod bio „nije potpuna”.
  assert.equal(zakljucak(r).izlaz, 1);
  const isto = await prema((t) => t, uvjeti);
  assert.deepEqual([isto.broj, zakljucak(isto).izlaz], [0, 3]);
  const drugi = await prema(zamijeni("<p>Prozor", '<p style="color:red">Prozor'), { ...uvjeti, korijeni: [[".traka", ".traka"], ["#d", "#d"]] });
  assert.ok(!drugi.nedosegnuto.some((x) => x.includes("izvan korijena")) && drugi.broj > 0, drugi.redci.join("\n"));
});

test("a hover or a press that differs only on a combination that is not explored is found", async () => {
  const uvjeti = { sirine: [1440, 400], istrazi: true };
  const samoOndje = (css) => `@media(min-width:1000px){[data-theme=light] ${css}}`;
  const uzor = `${samoOndje("p:hover{color:red}")} ${samoOndje("button:active{color:red}")} ${samoOndje("button:hover{opacity:.5}")}`;
  const prema2 = (nase) => prema((t) => t.replace(uzor, nase), uvjeti, pravilo(uzor)(TABLICA));
  const isto = await prema2(uzor);
  assert.deepEqual([isto.redci, isto.nedosegnuto, zakljucak(isto).izlaz], [[], [], 0]);
  assert.doesNotMatch(zakljucak(isto).tekst, /ispitan samo/);
  for (const [css, uzorak] of [["p:hover{color:red}", /color: .*[[ ]1440 light, mišem na p „Kratko”/], ["button:active{color:red}", /color: .*[[ ]1440 light, pritisak na button#g/], ["button:hover{opacity:.5}", /opacity: .*[[ ]1440 light, (mišem|pritisak) na button#g/]]) {
    const r = await prema2(uzor.replace(samoOndje(css), ""));
    ima(r, uzorak);
    assert.equal(zakljucak(r).izlaz, 1);
  }
});

test("rows that differ in what the rule changes inside them are not sampled as equal", async () => {
  // Samo zadnja dva retka imaju oznaku koju miš otkriva.
  const stranica = pravilo(".z{opacity:0}tr:hover .z{opacity:1}")(TABLICA).replace(/<td>predan<\/td><\/tr>(?=<\/tbody>|<tr><td>Rad 11)/g, '<td><i class="z">nova</i></td></tr>');
  const r = await prema(zamijeni("tr:hover .z{opacity:1}", ""), { sirine: [1050], teme: ["light"], istrazi: true }, stranica);
  ima(r, /opacity: 1 → 0/);
});

test("a row that reacts through a listener on the document or on the frame around it is tried", async () => {
  const uvjeti = { sirine: [1050], teme: ["light"], istrazi: true };
  const slusa = (kod) => TABLICA.replace("</body>", `<p id="ispis"></p><script>const pokazi=(e)=>{const r=e.target.closest?.("tr");if(r)document.querySelector("#ispis").textContent=r.textContent};${kod}</script></body>`);
  const klik = 'document.addEventListener("click",pokazi)';
  const isto = await prema((t) => t, uvjeti, slusa(klik));
  assert.deepEqual([isto.redci, isto.nedosegnuto], [[], []]);
  assert.ok(isto.pokrivenost.reagiralo >= 1 && isto.pokrivenost.stanja >= 1, JSON.stringify(isto.pokrivenost));
  for (const kod of [klik, 'window.addEventListener("click",pokazi)', 'document.onclick=pokazi', 'document.querySelector("table").addEventListener("click",pokazi)', 'document.addEventListener("mouseover",pokazi)']) {
    const r = await prema(zamijeni("if(r)", "if(!r)"), uvjeti, slusa(kod));
    ima(r, /ponašanje .*td.*: mijenja zaslon → ne mijenja ništa/);
  }
  // Kvar samo na jednom od jednakih redaka.
  ima(await prema(zamijeni("if(r)", 'if(r&&!r.textContent.startsWith("Rad 9"))'), uvjeti, slusa(klik)), /ponašanje .*Rad 9/);
  // Reagira samo kod nas.
  ima(await prema(zamijeni("if(r)", "if(e.target.tagName==='H1'||r)"), uvjeti, slusa(klik).replace("r.textContent}", "(r??e.target).textContent}")), /ponašanje h1.*: ne mijenja ništa → mijenja zaslon/);
});

test("a click is tried also when the hover before it already changes the screen", async () => {
  const uvjeti = { sirine: [1050], teme: ["light"], istrazi: true, granice: { dubina: 1 } };
  const redci = ["Prvi", "Drugi", "Treći", "Četvrti"].map((t) => `<tr><td>${t}</td></tr>`).join("");
  const stranica = (prelazak) => `<!doctype html><html lang="hr"><body><button>Gumb</button><table><tbody>${redci}</tbody></table><p id="ispis"></p>
<script>document.addEventListener("click",(e)=>{const r=e.target.closest?.("tr");if(r)document.querySelector("#ispis").textContent=r.textContent});
document.addEventListener("mouseover",(e)=>{const r=e.target.closest?.("tr");if(r)${prelazak}})</script></body></html>`;
  const [naslov, oznaka] = ['r.title="Otvori "+r.textContent', 'for(const x of document.querySelectorAll("tr"))x.setAttribute("aria-current",String(x===r))'];
  const isto = await prema((t) => t, uvjeti, stranica(naslov));
  assert.deepEqual([isto.redci, isto.nedosegnuto], [[], []]);
  for (const [prelazak, a, b] of [
    [naslov, "if(r)document", "if(!r)document"], // klik ne radi ni na jednom retku
    [naslov, "if(r)document", 'if(r&&r.textContent!=="Treći")document'], // ne radi samo na jednom
    [oznaka, "=r.textContent}", '=(r.textContent==="Treći"?r.previousElementSibling:r).textContent}'], // otvara krivi redak
  ]) ima(await prema(zamijeni(a, b), uvjeti, stranica(prelazak)), /klik|Treći|Prvi/);
});

test("console errors, attributes and images are compared", async () => {
  const uvjeti = { sirine: [400], teme: ["light"] };
  ima(await prema(zamijeni("<script>", "<script>console.error('pukla veza');"), uvjeti), /konzola .*samo kod nas: \(nema\) → pukla veza/);
  ima(await prema(zamijeni('<button id="b">', '<button id="b" title="Opis">'), uvjeti), /atribut .*title: \(nema\) → Opis/);
  const platno = `${STRANICA}<canvas width="40" height="40"></canvas><script>const c=document.querySelector("canvas").getContext("2d");c.fillStyle="red";c.fillRect(0,0,20,20)</script>`;
  jedan(await prema(zamijeni('fillStyle="red"', 'fillStyle="blue"'), uvjeti, platno), /slika .*drukčija slika, 400 px/);
});

test("demo data left on our side is a difference of its own, in any state, and a missing list is not a success", async () => {
  const uvjeti = { sirine: [400], teme: ["light"], probniPodaci: ["Ana Ogledni", { selektor: ".rok" }] };
  const osoba = (ime, rok) => `<!doctype html><html><body><h1>Predani rad</h1><p>Student: <b>${ime.split(" ")[0]}</b> <i>${ime.split(" ")[1]}</i></p><p class="rok">${rok}</p><button title="Piši: ${ime}">Poruka</button><p>analiza</p></body></html>`;
  const uzor = osoba("Ana Ogledni", "do 5. svibnja");
  const isto = await prema((t) => t, uvjeti, uzor);
  assert.equal(isto.broj, 2, isto.redci.join("\n"));
  ima(isto, /^probni .*Ana Ogledni → vidi se kod nas/);
  ima(isto, /^probni .*do 5\. svibnja/);
  const svoje = await prema(() => osoba("Iva Horvat", "do 9. lipnja"), uvjeti, uzor);
  assert.ok(svoje.broj > 0 && svoje.redci.every((x) => !x.startsWith("probni")), svoje.redci.join("\n"));
  const naslov = await prema(() => osoba("Iva Horvat", "do 9. lipnja").replace("Piši: Iva Horvat", "Piši: Ana Ogledni"), uvjeti, uzor);
  ima(naslov, /^probni .*Ana Ogledni → vidi se kod nas \(button\)/);
  const bez = await prema((t) => t, { ...uvjeti, probniPodaci: undefined }, uzor);
  assert.match(bez.nedosegnuto.join("\n"), /opis nema polje probniPodaci/);
  assert.notEqual(zakljucak(bez).izlaz, 0);
});

test("an agreed deviation is left out, and a stale one is named", async () => {
  const odstupanja = [{ selektor: "#b", svojstvo: "opacity", razlog: "r" }, { selektor: "#c", svojstvo: "opacity", razlog: "r" }];
  const r = await prema(zamijeni("opacity:.6}", "opacity:.7}"), { odstupanja, stanja });
  assert.ok(r.redci.every((x) => !x.includes("button#b")), r.redci.join("\n"));
  assert.deepEqual(r.neiskoristeno, [odstupanja[1]]);
  // Prihvaćeno se vidi u završnom retku i u popisu, s razlogom.
  const jednako = await prema(zamijeni('id="b"', 'id="b" style="color:red"'), { odstupanja: [{ selektor: "#b", svojstvo: "color", razlog: "dogovoreno u ogledu" }], sirine: [400], teme: ["light"] });
  assert.equal(jednako.broj, 0, jednako.redci.join("\n"));
  const tekst = ispis(jednako).redci.join("\n");
  assert.match(tekst, /prihvaćeno odstupanje #b, color: razlika 1, razlog: dogovoreno u ogledu/);
  assert.match(tekst.split("\n").at(-1), /prihvaćenih razlika: 1 \(odstupanja: 1\)/);
  // Selektor za koji se tek na stranici vidi da obuhvaća sve.
  const sve = await prema((t) => t, { odstupanja: [{ selektor: "body > :not(x)", svojstvo: "*", razlog: "r" }], sirine: [400], teme: ["light"] });
  assert.match(sve.nedosegnuto.join("\n"), /hvata cijeli korijen/);
});

test("a wrapper the original does not have can be named and is then transparent", async () => {
  const omotaj = (t) => t.replace('<p class="znak">Tekst <b>rada</b></p>', '<div class="omot"><p class="znak">Tekst <b>rada</b></p></div>').replace("</style>", ".omot{display:contents}</style>");
  assert.ok((await prema(omotaj)).broj > 0);
  assert.equal((await prema(omotaj, { omotaci: [{ selektor: ".omot", razlog: "r" }] })).broj, 0);
});

test("the order of declarations in a keyframe is not a difference unless it decides the value", async () => {
  const kadar = (from) => (t) => t.replace("from{opacity:0}", "from{" + from + "}");
  const prema2 = (uzor, nas) => prema(zamijeni(uzor, nas), { sirine: [400], teme: ["light"] }, kadar(uzor)(STRANICA));
  assert.deepEqual((await prema2("transform:translateY(9px);opacity:0", "opacity:0;transform:translateY(9px)")).redci, []);
  // Prava razlika, i kad je uz nju promijenjen redoslijed.
  ima(await prema2("transform:translateY(9px);opacity:0", "opacity:0;transform:translateY(8px)"), /@keyframes ulaz/);
  // Isto svojstvo dvaput, ili pod dva imena: vrijedi zadnje.
  ima(await prema2("opacity:0;opacity:.5", "opacity:.5;opacity:0"), /@keyframes ulaz/);
  ima(await prema2("margin-left:1px;margin-inline-start:2px", "margin-inline-start:2px;margin-left:1px"), /@keyframes ulaz/);
  ima(await prema2("width:10px;inline-size:20px", "inline-size:20px;width:10px"), /@keyframes ulaz/);
});

test("only the exact expected answer is allowed, and it has to happen", async () => {
  const x = { metoda: "GET", putanja: "/nema.json?v=1", status: 404, razlog: "podatak još ne postoji" };
  const uz = (ocekivaniOdgovori, kod = 'fetch("/nema.json?v=1")') => prema(zamijeni("</body>", "<script>" + kod + "</script></body>"), { sirine: [400], teme: ["light"], ocekivaniOdgovori });
  const isto = await uz([x]);
  assert.deepEqual(isto.redci, []);
  assert.match(isto.izuzeca.join("\n"), /očekivani odgovor GET \/nema\.json\?v=1 404: podatak još ne postoji/);
  ima(await uz([]), /nije učitano \(404\): nema\.json/);
  for (const drugi of [{ ...x, metoda: "POST" }, { ...x, putanja: "/nema.json" }, { ...x, putanja: "/nema.json?v=2" }, { ...x, status: 403 }]) {
    const r = await uz([drugi]);
    ima(r, /nije učitano \(404\)/);
    ima(r, /očekivani odgovor se nije dogodio/);
    assert.equal(zakljucak(r).izlaz, 1);
  }
  // Uz očekivani odgovor sve drugo u konzoli i dalje je greška.
  ima(await uz([x], 'fetch("/nema.json?v=1");console.error("puklo")'), /puklo/);
  ima(await uz([x], 'fetch("/nema.json?v=1");fetch("/drugo.json")'), /nije učitano \(404\): drugo\.json/);
  jedan(await uz([x], ""), /očekivani odgovor se nije dogodio/);
});

test("a page of a development server is never a proof, even with no difference", async () => {
  const zove = (put) => prema((t) => t.replace("<script>", `<script>fetch("${put}");`), { ocekivaniOdgovori: [{ metoda: "GET", putanja: put, status: 404, razlog: "zahtjev razvojnog poslužitelja" }] });
  const razvojna = await zove("/@vite/client");
  assert.deepEqual([razvojna.broj, zakljucak(razvojna).izlaz], [0, 3], razvojna.redci.join("\n"));
  ok(razvojna, true);
  ok(await zove("/api/v1/veza"), false);
  const veza = await prema((t) => t.replace("<script>", '<script>new WebSocket("ws://127.0.0.1:9/aplikacija/_next/hmr?id=a");'));
  ok(veza, true);
  // List koji se učita samo u gotovoj izgradnji: ondje je razlika, a u razvojnom načinu je nema.
  assert.equal(zakljucak(await prema((t) => t.replace("</style>", "</style><style>.znak b{color:rgb(1,2,3)}</style>"))).izlaz, 1);
  function ok(r, ocekivano) { assert.equal(r.nedosegnuto.some((x) => /razvojnom načinu/.test(x)), ocekivano, r.nedosegnuto.join("\n")); }
});
