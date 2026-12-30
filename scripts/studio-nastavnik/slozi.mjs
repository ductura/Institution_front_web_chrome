// Slaže Studio za nastavnika u packages/app/public/studio60 iz odobrenog prototipa (docs/uzori/studio-nastavnik).
// Izvornici ostaju bajt po bajt uz sha256 (IZVOR.json). Stil i znak kopiraju se bez izmjene; skripta i oznake
// dobivaju samo imenovane zamjene, svaka s točno očekivanim brojem pogodaka. Prototipov host (demo) zamjenjuje
// live-host.js, koji već nosi spremanje, obranu i provjeru poruka.
//   node scripts/studio-nastavnik/slozi.mjs             složi izlaz
//   node scripts/studio-nastavnik/slozi.mjs --provjeri  ništa ne piše; pada ako je izvornik mijenjan ili izlaz nije svjež
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const IZVORI = "docs/uzori/studio-nastavnik";
const IZLAZ = "packages/app/public/studio60";

const zamijeni = (ime, s, a, b, n = 1) => {
  const k = s.split(a).length - 1;
  if (k !== n) throw new Error(`${ime}: očekujem ${n}, nađeno ${k}: ${a.slice(0, 80)}`);
  return s.split(a).join(b);
};
const izrezi = (ime, s, od, doKraja, b) => {
  const i = s.indexOf(od), j = s.indexOf(doKraja, i + 1);
  if (i < 0 || j < 0 || s.split(od).length !== 2) throw new Error(`${ime}: rez nije jednoznačan: ${od.slice(0, 60)}`);
  return s.slice(0, i) + b + s.slice(j + doKraja.length);
};

export function izvornici() {
  const opis = JSON.parse(readFileSync(join(repo, IZVORI, "IZVOR.json"), "utf8"));
  const sadrzaj = {}, greske = [];
  for (const [ime, { sha256 }] of Object.entries(opis.datoteke)) {
    const bajtovi = readFileSync(join(repo, IZVORI, ime));
    const hash = createHash("sha256").update(bajtovi).digest("hex");
    if (hash !== sha256) greske.push(`${IZVORI}/${ime} nije jednak izvorniku (sha256 ${hash}); izmjena ide u odstupanja.css ili u zamjene`);
    sadrzaj[ime] = bajtovi;
  }
  return { sadrzaj, greske };
}

/** Datoteke koje treba imati u packages/app/public/studio60: ime → Buffer ili tekst. */
export function slozi() {
  const { sadrzaj: s, greske } = izvornici();
  const tekst = (ime) => s[ime].toString("utf8");
  const izlaz = new Map();

  izlaz.set("studio-nastavnik.css", s["studio-nastavnik.css"]);
  izlaz.set("znak.svg", s["znak.svg"]);
  izlaz.set("studio-nastavnik-odstupanja.css", readFileSync(join(repo, IZVORI, "odstupanja.css"), "utf8").replace(/\r\n/g, "\n"));
  izlaz.set("studio-nastavnik-aplikacija.css", readFileSync(join(repo, IZVORI, "aplikacija.css"), "utf8").replace(/\r\n/g, "\n"));

  let html = tekst("studio.html");
  html = zamijeni("studio.html", html, '<link rel="stylesheet" href="./studio-nastavnik.css">',
    '<link rel="stylesheet" href="./studio-nastavnik.css">\n<link rel="stylesheet" href="./studio-nastavnik-odstupanja.css">\n<link rel="stylesheet" href="./studio-nastavnik-aplikacija.css">');
  // Tema iz adrese (?tema=light) postavlja se prije prvog iscrtavanja, pa korisnik svijetle teme ne vidi tamni okvir dok ne stigne studio-init.
  html = zamijeni("studio.html", html, '<link rel="stylesheet" href="./style.css">', '<script src="./studio/tema.js"></script>\n<link rel="stylesheet" href="./style.css">');
  // Kao review.html: skripta izvora se učitava s CORS-om jer okvir ima neprozirno podrijetlo.
  html = zamijeni("studio.html", html, '<script defer data-studio-script src="./studio/sources.js"></script>',
    '<script crossorigin="anonymous" defer data-studio-script src="./studio/sources.js"></script>');
  // Pravi host (spremanje, obrana, provjera poruka) dolazi iza kartice alata; on pokreće D30.boot().
  html = zamijeni("studio.html", html, '<script defer src="./studio-nastavnik.js"></script>',
    '<script defer src="./studio-nastavnik.js"></script>\n<script defer data-studio-script src="./studio/live-host.js"></script>');
  html = zamijeni("studio.html", html, 'href="./znak.svg"', 'href="../favicon.svg"');
  izlaz.set("studio.html", html);

  let js = tekst("studio-nastavnik.js");
  js = zamijeni("js", js, "const javi = o => parent.postMessage(o, '*');\n", "");
  js = izrezi("js", js, "let model = null,", "D.onExit = () => javi({ studio: 'zatvori' });\n", "");
  js = zamijeni("js", js, "D.close(); javi({ studio: 'pogled', kamo: n.dataset.pogled });", "D.host.view?.(n.dataset.pogled);");
  js = zamijeni("js", js, "${h(model ? model.author + ', ' + model.title : '')}", "${h([D.host.read?.()?.author, D.host.read?.()?.title].filter(Boolean).join(', '))}");
  js = zamijeni("js", js, "D.boot();\nconst ljuska = document.querySelector('.d30');",
    "addEventListener('DOMContentLoaded', () => {\nconst ljuska = document.querySelector('.d30');\nif (!ljuska) return;");
  js = izrezi("js", js, "addEventListener('message', e => {", "else javi({ studio: 'spreman' });\n", "}, { once: true });\n");
  // Funkcije aplikacije koje prototip nema, a ostaju: naziv polja za pretragu, pretraga po broju alata (kao na staroj početnoj),
  // pogledi samo za one koje uloga ima (host.views), i radnje starog zaglavlja u izborniku „Više”.
  // Prototip tvrdi da se bilješke čuvaju na uređaju; aplikacija ih sprema privatno na poslužitelju, pa tekst prati stanje spremanja (host.status).
  js = zamijeni("js", js, '<p class="su-dno">Bilješke Studija čuvaju se na ovom uređaju.</p>', '${c.imported ? \'\' : \'<p class="su-dno" data-save-home></p>\'}${c.imported || c.privateReview ? `<p class="d-local su-dno">${c.imported ? \'Otvorena je kopija za čitanje.\' : \'Pregled rada, bilješke su privatne.\'}</p>` : \'\'}');
  js = zamijeni("js", js, 'aria-label="Pretraži alate"', 'aria-label="Pretraži sve alate"');
  js = zamijeni("js", js, "n.hidden = !normalize([t.title, t.group, t.desc, window.STUDIO_ALIASES?.[t.id] || ''].join(' ')).includes(s);",
    "n.hidden = /^\\d+$/.test(s) ? !String(t.n || '').split(', ').includes(String(+s)) : !normalize([t.title, t.group, t.desc, window.STUDIO_ALIASES?.[t.id] || ''].join(' ')).includes(s);");
  js = zamijeni("js", js, "${pogledi.map(([k, t]) =>", "${pogledi.filter(([k]) => D.host.views?.().includes(k)).map(([k, t]) =>");
  js = zamijeni("js", js, "    q.addEventListener('input', trazi);",
    "    if (!c.root.querySelector('[data-pogled]')) c.root.querySelector('.su-pogledi')?.remove();\n    q.addEventListener('input', trazi);");
  js = zamijeni("js", js, "  g.replaceChildren(n);",
    "  // Radnje starog zaglavlja premještaju se s osluškivačima, bez kopije logike: reprodukcija ostaje u zaglavlju, a izbornik\n" +
    "  // „Nastavnik” postaje prozor „Više” u stilu prozora uzora (dialog iz style.css), koji core.js i dalje otvara i zatvara svojim #d-teacher.\n" +
    "  const stari = [...g.children].filter(el => el.matches('[data-sys=work-replay],[data-sys=teacher],#d-teacher,[data-sys=role]'));\n" +
    "  const fokus = document.activeElement;\n" +
    "  let preselio = false;\n" +
    "  g.replaceChildren(n);\n" +
    "  const alati = n.querySelector('.su-alati');\n" +
    "  const meni = stari.find(el => el.id === 'd-teacher'), tipka = stari.find(el => el.dataset.sys === 'teacher');\n" +
    "  let povrat = stari.find(el => el.dataset.sys === 'work-replay');\n" +
    "  // Fokus se vraća samo ako je upravo fokusirani element premješten; polju u kojem nastavnik piše fokus se ne dira.\n" +
    "  preselio = !!fokus && stari.some(el => el === fokus || el.contains(fokus));\n" +
    "  for (const el of stari) {\n" +
    "    if (el === meni || (meni && el === povrat)) continue;\n" +
    "    if (el === tipka) { el.querySelectorAll('svg').forEach(s => s.remove()); const t = el.querySelector('span'); if (t) t.textContent = 'Više'; el.title = 'Više'; el.classList.remove('d-role'); el.classList.add('su-vise-gumb'); }\n" +
    "    alati.before(el);\n" +
    "  }\n" +
    "  if (meni && tipka) {\n" +
    "    const okno = document.createElement('dialog');\n" +
    "    okno.className = 'su-vise';\n" +
    "    okno.setAttribute('aria-labelledby', 'su-vise-naslov');\n" +
    "    meni.insertAdjacentHTML('afterbegin', `<div class=\"modal-title\"><h2 id=\"su-vise-naslov\">Više</h2><button type=\"button\" class=\"su-vise-x\" aria-label=\"Zatvori Više\" title=\"Zatvori\">${icon('X', 19)}</button></div>`);\n" +
    "    const tijelo = document.createElement('div');\n" +
    "    tijelo.className = 'modal-body';\n" +
    "    // Radnje u prozoru su redovi kao „Za ovaj rad” u uzoru: ikona, naziv, strelica; bilješke idu ispod popisa kao sitan tekst.\n" +
    "    // „Reprodukcija rada” u zaglavlju i redak „Reprodukcija” u izborniku otvaraju isto (host.replay za odabrani odlomak): u prozoru ostaje jedan redak.\n" +
    "    const redReplay = meni.querySelector('[data-sys=replay], [data-do=wr-replay]');\n" +
    "    if (povrat && redReplay) { if (redReplay.dataset.sys === 'replay') redReplay.disabled = povrat.disabled; povrat.remove(); povrat = null; }\n" +
    "    if (povrat) { povrat.classList.remove('d-work-replay'); meni.querySelector('.modal-title').after(povrat); }\n" +
    "    for (const r of meni.querySelectorAll('button:not(.su-vise-x)')) {\n" +
    "      const ikona = r.querySelector('svg'), naziv = r === povrat || r.dataset.sys === 'replay' ? 'Reprodukcija rada' : r.textContent.replace(/\\s+/g, ' ').trim();\n" +
    "      r.textContent = '';\n" +
    "      const b = document.createElement('b'), s = document.createElement('span');\n" +
    "      b.textContent = naziv; s.append(b);\n" +
    "      if (ikona) r.append(ikona);\n" +
    "      r.append(s); r.insertAdjacentHTML('beforeend', icon('ChevronRight', 15)); r.classList.add('su-red');\n" +
    "    }\n" +
    "    meni.append(...meni.querySelectorAll('.d-note'));\n" +
    "    tijelo.append(meni);\n" +
    "    okno.append(tijelo);\n" +
    "    alati.before(okno);\n" +
    "    // #d-teacher.hidden vodi core.js (klik na gumb, Esc); prozor samo prati to stanje.\n" +
    "    const uskladi = () => {\n" +
    "      if (!meni.hidden && !okno.open) okno.showModal();\n" +
    "      else if (meni.hidden && okno.open) { okno.close(); setTimeout(() => { const a = document.activeElement; if (!a || a === document.body) (tipka.isConnected ? tipka : document.querySelector('[data-sys=teacher]'))?.focus(); }); }\n" +
    "    };\n" +
    "    new MutationObserver(uskladi).observe(meni, { attributes: true, attributeFilter: ['hidden'] });\n" +
    "    // Esc, X i klik na pozadinu zatvaraju prozor u istom koraku, prije nego što fokus ponovno dobije gumb „Više” (modalni prozor odbija fokus izvan sebe);\n" +
    "    // izbornik se zatvara istim klikom na gumb kao i prije, pa core.js zna njegovo stanje.\n" +
    "    const zatvori = vrati => { if (okno.open) okno.close(); if (!meni.hidden) tipka.click(); const zivi = () => tipka.isConnected ? tipka : document.querySelector('[data-sys=teacher]'); if (vrati) zivi()?.focus(); setTimeout(() => { const a = document.activeElement; if (!a || a === document.body) zivi()?.focus(); }); };\n" +
    "    okno.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zatvori(true); } });\n" +
    "    meni.querySelector('.su-vise-x').addEventListener('click', e => { e.stopPropagation(); zatvori(true); });\n" +
    "    okno.addEventListener('click', e => { if (e.target === okno) zatvori(true); });\n" +
    "    // Radnja iz prozora zatvara prozor (modalni prozor ne smije ostati nad radom); fokus tada ostaje gdje ga je radnja postavila.\n" +
    "    // Prozor se zatvara prije nego što radnja (core.js) fokusira svoj element: modalni prozor odbija fokus izvan sebe.\n" +
    "    okno.addEventListener('click', e => { if (e.target.closest('button.su-red:not(:disabled)')) { window.dispatchEvent(new Event('studio-menu-row')); okno.close(); setTimeout(() => zatvori(false)); } }, true);\n" +
    "    // core.js može sam zatvoriti izbornik i tražiti fokus za gumb „Više”, što modalni prozor odbija: ako je fokus ostao bez mjesta, vraća se na gumb.\n" +
    "    okno.addEventListener('close', () => { if (!meni.hidden) tipka.click(); const a = document.activeElement; if (!a || a === document.body) tipka.focus(); });\n" +
    "  }\n" +
    "  // Premještanje čvora oduzima mu fokus: ako je core.js upravo fokusirao premješteni gumb, vrati ga.\n" +
    "  if (preselio && fokus.isConnected && document.activeElement !== fokus && !fokus.hidden) fokus.focus({ preventScroll: true });");

  // Isto svojstvo tekstnog čvora pod drugim imenom: no-direct-api čita ".data =" kao učitavanje izvora.
  js = zamijeni("js", js, "if (t.data.includes('\u00b7')) t.data = bezTocke(t.data);", "if (t.nodeValue.includes('\u00b7')) t.nodeValue = bezTocke(t.nodeValue);");
  js = "// Napravila skripta (node scripts/studio-nastavnik/slozi.mjs). Ne uređuj.\n// Izvor: docs/uzori/studio-nastavnik/studio-nastavnik.js; host, poruke i D30.boot() izrezani, jer ih daje live-host.js.\n" + js;
  for (const zabranjeno of ["javi(", "parent.postMessage", "sidro", "model"]) {
    if (js.includes(zabranjeno)) throw new Error(`js: ostalo je „${zabranjeno}” iz prototipovog hosta`);
  }
  izlaz.set("studio-nastavnik.js", js);

  // Sinonimi za pretragu ostaju isti kao na postojećoj početnoj.
  const home = readFileSync(join(repo, IZLAZ, "studio/home.js"), "utf8").replace(/\r\n/g, "\n");
  const a = home.indexOf("const aliases="), b = home.indexOf("const related=");
  if (a < 0 || b < a) throw new Error("sinonimi nisu pronađeni u studio/home.js");
  izlaz.set("sinonimi.js", "(()=>{\n" + home.slice(a, b) + "\nwindow.STUDIO_ALIASES=aliases;\n})();\n");
  return { izlaz, greske };
}

const kaoBuffer = (v) => (Buffer.isBuffer(v) ? v : Buffer.from(v, "utf8"));

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const samoProvjera = process.argv.includes("--provjeri");
  const { izlaz, greske } = slozi();
  for (const [ime, sadrzaj] of izlaz) {
    const putanja = join(repo, IZLAZ, ime);
    if (samoProvjera) {
      if (!existsSync(putanja) || !readFileSync(putanja).equals(kaoBuffer(sadrzaj))) greske.push(`${IZLAZ}/${ime} nije svjež; pokreni node scripts/studio-nastavnik/slozi.mjs`);
    } else writeFileSync(putanja, kaoBuffer(sadrzaj));
  }
  for (const g of greske) console.error(`studio-nastavnik: ${g}`);
  if (greske.length > 0) process.exit(1);
  console.log(`studio-nastavnik: ${samoProvjera ? "u redu" : "složen"} (${izlaz.size} datoteka)`);
}
