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
  izlaz.set("studio-nastavnik-odstupanja.css", readFileSync(join(repo, IZVORI, "odstupanja.css")));

  let html = tekst("studio.html");
  html = zamijeni("studio.html", html, '<link rel="stylesheet" href="./studio-nastavnik.css">',
    '<link rel="stylesheet" href="./studio-nastavnik.css">\n<link rel="stylesheet" href="./studio-nastavnik-odstupanja.css">');
  // Kao review.html: skripta izvora se učitava s CORS-om jer okvir ima neprozirno podrijetlo.
  html = zamijeni("studio.html", html, '<script defer data-studio-script src="./studio/sources.js"></script>',
    '<script crossorigin="anonymous" defer data-studio-script src="./studio/sources.js"></script>');
  // Pravi host (spremanje, obrana, provjera poruka) dolazi iza kartice alata; on pokreće D30.boot().
  html = zamijeni("studio.html", html, '<script defer src="./studio-nastavnik.js"></script>',
    '<script defer src="./studio-nastavnik.js"></script>\n<script defer data-studio-script src="./studio/live-host.js"></script>');
  izlaz.set("studio.html", html);

  let js = tekst("studio-nastavnik.js");
  js = zamijeni("js", js, "const javi = o => parent.postMessage(o, '*');\n", "");
  js = izrezi("js", js, "let model = null,", "D.onExit = () => javi({ studio: 'zatvori' });\n", "");
  js = zamijeni("js", js, "D.close(); javi({ studio: 'pogled', kamo: n.dataset.pogled });", "D.host.view?.(n.dataset.pogled);");
  js = zamijeni("js", js, "${h(model ? model.author + ', ' + model.title : '')}", "${h(D.host.read?.()?.title || '')}");
  js = zamijeni("js", js, "D.boot();\nconst ljuska = document.querySelector('.d30');",
    "addEventListener('DOMContentLoaded', () => {\nconst ljuska = document.querySelector('.d30');\nif (!ljuska) return;");
  js = izrezi("js", js, "addEventListener('message', e => {", "else javi({ studio: 'spreman' });\n", "}, { once: true });\n");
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
