// Ograničava stilove odobrenog prototipa na jedan zaslon. Mijenjaju se samo selektori i imena animacija,
// nikad vrijednosti. Svakom se selektoru dodaje točno jedna klasa (korijen), pa međusobna prednost
// pravila uzora ostaje ista, a stil ne izlazi izvan zaslona.
//
//   :root, html   → korijen        :root[data-theme=light] .x → :root[data-theme=light] <korijen> .x
//   body.stanje   → tijelo.stanje  *                          → <korijen>, <korijen> *
//
// Što ne može sigurno prevesti (ugniježđena pravila, @import, body usred selektora), prijavi greškom.

const PRENOSI = new Set(["media", "supports", "container", "layer"]);
const JEDNOSTAVAN = /^(?:\.[A-Za-z_][\w-]*|\[[A-Za-z_][\w-]*(?:="[^"\]]*")?\])$/;
const OPCE_ANIMACIJE = new Set(["none", "initial", "inherit", "unset", "revert", "normal", "reverse", "alternate", "both", "forwards", "backwards", "infinite", "running", "paused", "linear", "ease"]);

function greska(poruka, isjecak = "") {
  throw new Error(`css-uzora: ${poruka}${isjecak ? `: ${isjecak.trim().replace(/\s+/g, " ").slice(0, 120)}` : ""}`);
}

/** Greška koju rješava odluka čovjeka u opisu; `polje` je ime postavke. */
function traziOdluku(polje, poruka) {
  throw Object.assign(new Error(`css-uzora: ${poruka}`), { polje });
}

/** Mjesto iza komentara, niza ili izbjegnutog znaka koji počinje na `i`; inače isti `i`. */
function preskoci(css, i) {
  if (css.startsWith("/*", i)) {
    const kraj = css.indexOf("*/", i + 2);
    if (kraj < 0) greska("komentar nije zatvoren", css.slice(i));
    return kraj + 2;
  }
  if (css[i] === '"' || css[i] === "'") {
    let j = i + 1;
    while (j < css.length && css[j] !== css[i]) j += css[j] === "\\" ? 2 : 1;
    if (j >= css.length) greska("niz nije zatvoren", css.slice(i));
    return j + 1;
  }
  return css[i] === "\\" ? i + 2 : i;
}

/** Prvo mjesto nekog od znakova izvan nizova, komentara i zagrada; -1 kad ga nema. */
function nadji(css, od, znakovi) {
  let dubina = 0;
  for (let i = od; i < css.length; ) {
    const dalje = preskoci(css, i);
    if (dalje !== i) { i = dalje; continue; }
    if (dubina === 0 && znakovi.includes(css[i])) return i;
    if (css[i] === "(" || css[i] === "[") dubina += 1;
    else if (css[i] === ")" || css[i] === "]") dubina -= 1;
    i += 1;
  }
  return -1;
}

function krajBloka(css, od) {
  let dubina = 0;
  for (let i = od; i < css.length; ) {
    const dalje = preskoci(css, i);
    if (dalje !== i) { i = dalje; continue; }
    if (css[i] === "{") dubina += 1;
    if (css[i] === "}" && (dubina -= 1) === 0) return i;
    i += 1;
  }
  return greska("blok nije zatvoren", css.slice(od));
}

function razdvoji(tekst, znak) {
  const dijelovi = [];
  let od = 0;
  for (let i = nadji(tekst, 0, znak); i >= 0; i = nadji(tekst, od, znak)) {
    dijelovi.push(tekst.slice(od, i));
    od = i + 1;
  }
  return [...dijelovi, tekst.slice(od)];
}

function bezKomentara(css) {
  let izlaz = "";
  for (let i = 0; i < css.length; ) {
    const dalje = preskoci(css, i);
    if (dalje === i) { izlaz += css[i]; i += 1; continue; }
    if (!css.startsWith("/*", i)) izlaz += css.slice(i, dalje);
    i = dalje;
  }
  return izlaz;
}

/** Dijelovi jednog bloka: `uvod` je razmak i komentar ispred pravila, `tijelo` je null kod naredbe s „;”. */
function* pravila(css) {
  let i = 0;
  while (i < css.length) {
    const od = i;
    for (;;) {
      if (/\s/.test(css[i] ?? "")) i += 1;
      else if (css.startsWith("/*", i)) i = preskoci(css, i);
      else break;
    }
    const uvod = css.slice(od, i);
    if (i >= css.length) { yield { uvod, glava: "", tijelo: null }; return; }
    const stoj = nadji(css, i, "{;}");
    if (stoj < 0 || css[stoj] === "}") greska("neočekivan tekst izvan pravila", css.slice(i));
    if (css[stoj] === ";") { yield { uvod, glava: css.slice(i, stoj), tijelo: null }; i = stoj + 1; continue; }
    const kraj = krajBloka(css, stoj);
    yield { uvod, glava: css.slice(i, stoj), tijelo: css.slice(stoj + 1, kraj) };
    i = kraj + 1;
  }
}

const imePravila = (glava) => /^@(-?[\w-]+)/.exec(glava)?.[1].toLowerCase();

const jednako = (selektor) => bezKomentara(selektor).replace(/\s+/g, " ").replace(/ ?([,>+~]) ?/g, "$1").trim();

/** Izostavlja dogovorene deklaracije; `iskoristeno` pamti koje su nađene. */
function izostaviDeklaracije(glava, tijelo, popis, iskoristeno) {
  const vrijede = popis.filter((p) => jednako(p.selektor) === jednako(glava));
  if (vrijede.length === 0) return tijelo;
  return razdvoji(tijelo, ";").filter((d) => {
    const ime = /^\s*(-?-?[\w-]+)\s*:/.exec(bezKomentara(d))?.[1].toLowerCase();
    const pogodak = vrijede.find((p) => p.svojstvo.toLowerCase() === ime);
    if (pogodak) iskoristeno.add(pogodak);
    return !pogodak;
  }).join(";");
}

/** Sve deklaracije redom kojim stoje u datoteci, bez obzira na selektore. */
export function deklaracije(css) {
  const sve = [];
  for (const { glava, tijelo } of pravila(css)) {
    if (tijelo === null) continue;
    const ime = imePravila(glava);
    if (PRENOSI.has(ime) || /keyframes$/.test(ime ?? "")) sve.push(...deklaracije(tijelo));
    else sve.push(...razdvoji(bezKomentara(tijelo), ";").map((d) => d.trim()).filter(Boolean));
  }
  return sve;
}

function rastavi(selektor) {
  const dijelovi = [];
  let i = 0, spoj = "";
  const s = selektor.trim();
  while (i < s.length) {
    const od = i;
    while (i < s.length && !/[\s>+~]/.test(s[i])) {
      if (s[i] === "[" || s[i] === "(") {
        const kraj = nadji(s, i + 1, s[i] === "[" ? "]" : ")");
        if (kraj < 0) greska("zagrada u selektoru nije zatvorena", s);
        i = kraj + 1;
      } else i = Math.max(preskoci(s, i), i + 1);
    }
    dijelovi.push({ spoj, tekst: s.slice(od, i) });
    const razmak = /^\s*([>+~]?)\s*/.exec(s.slice(i));
    spoj = razmak[1] || " ";
    i += razmak[0].length;
  }
  if (dijelovi.length === 0 || dijelovi.some((d) => d.tekst === "")) greska("nejasan selektor", selektor);
  return dijelovi;
}

/** Jednostavni selektori jednog sklopa: `a.b[c]:has(d)` → a, .b, [c], :has(d). */
function sitno(sklop) {
  const dijelovi = [];
  let i = 0;
  while (i < sklop.length) {
    const od = i;
    if (sklop[i] === "[") i = nadji(sklop, i + 1, "]") + 1;
    else {
      while (sklop[i] === ":" || (i === od && /[.#*]/.test(sklop[i] ?? ""))) i += 1;
      while (i < sklop.length && !/[.#:[(*]/.test(sklop[i])) i = Math.max(preskoci(sklop, i), i + 1);
      if (sklop[i] === "(") i = nadji(sklop, i + 1, ")") + 1;
    }
    dijelovi.push(sklop.slice(od, i));
  }
  return dijelovi;
}

function dokumentni(sklop) {
  const dijelovi = sitno(sklop);
  const glava = dijelovi.findIndex((d) => /^(?:html|body|:root)$/i.test(d));
  const ostalo = dijelovi.filter((_, i) => i !== glava);
  if (ostalo.some((d) => /:root\b|(?:^|[(\s>+~,])(?:html|body)(?![\w-])/i.test(d))) greska("html, body i :root unutar zagrada nisu podržani", sklop);
  return glava < 0 ? null : { vrsta: dijelovi[glava].toLowerCase(), uvjeti: ostalo };
}

/** Dodaje klasu portala prvom sklopu, iza imena elementa: dialog.x::backdrop → dialog.P.x::backdrop. */
function pripoji(sklop, klasa) {
  const dijelovi = sitno(sklop);
  const element = /^[A-Za-z]/.test(dijelovi[0]) || dijelovi[0] === "*";
  const ime = element && dijelovi[0] !== "*" ? dijelovi[0] : "";
  return ime + klasa + dijelovi.slice(element ? 1 : 0).join("");
}

const spoji = (dijelovi) => dijelovi.map((d, i) => (i === 0 ? d.tekst : `${d.spoj === " " ? " " : ` ${d.spoj} `}${d.tekst}`)).join("");
const veza = (spoj) => (spoj === " " || spoj === "" ? " " : ` ${spoj} `);

function ogradiSelektor(selektor, o) {
  const dijelovi = rastavi(selektor);
  const glave = [];
  while (dijelovi.length > 0) {
    const d = dokumentni(dijelovi[0].tekst);
    if (!d) break;
    if (/[+~]/.test(dijelovi[0].spoj)) greska("html i body ne mogu biti iza + ili ~", selektor);
    glave.push(d);
    dijelovi.shift();
  }
  if (dijelovi.some((d) => dokumentni(d.tekst))) greska("html, body ili :root usred selektora", selektor);

  const naDokumentu = (u) => u.startsWith("[") && o.dokument.includes(/^\[\s*([\w-]+)/.exec(u)?.[1]);
  const put = glave.map((g) => {
    const doc = g.uvjeti.filter(naDokumentu).join("");
    if (doc && g.vrsta === "body") greska("uvjet dokumenta stoji na body umjesto na :root", selektor);
    return g.vrsta + doc;
  }).join(" ");
  const uvjeti = (tijelo) => glave.filter((g) => (g.vrsta === "body") === tijelo).flatMap((g) => g.uvjeti.filter((u) => !naDokumentu(u))).join("");
  const imaTijelo = glave.some((g) => g.vrsta === "body");
  const [stanjeKorijena, stanjeTijela] = [uvjeti(false), uvjeti(true)];
  const ispred = put ? `${put} ` : "";
  const ostatak = spoji(dijelovi);

  let cilj;
  if (!imaTijelo || o.tijelo === o.korijen) cilj = o.korijen + stanjeKorijena + stanjeTijela;
  else cilj = (stanjeKorijena ? `:where(${o.korijen})${stanjeKorijena} ` : "") + o.tijelo + stanjeTijela;
  const izlaz = [];
  // „*” i „::selection” u uzoru vrijede i za sam html i body.
  if (glave.length === 0 && dijelovi.length === 1 && /^(?:\*|::)/.test(ostatak)) izlaz.push(o.korijen + ostatak.replace(/^\*/, ""));
  izlaz.push(ispred + cilj + (ostatak ? veza(dijelovi[0].spoj) + ostatak : ""));

  for (const p of o.izvan) {
    if (!ostatak) { if (!imaTijelo) izlaz.push(ispred + p + stanjeKorijena); continue; }
    const stanje = stanjeKorijena + stanjeTijela;
    if (/^[>\s]?$/.test(dijelovi[0].spoj)) izlaz.push(ispred + pripoji(dijelovi[0].tekst, p + stanje) + spoji([{ tekst: "" }, ...dijelovi.slice(1)]));
    if (dijelovi[0].spoj !== ">") izlaz.push(`${ispred}${p}${stanje} ${ostatak}`);
  }
  return izlaz;
}

function imenaAnimacija(css) {
  const imena = [];
  for (const { glava, tijelo } of pravila(css)) {
    const ime = imePravila(glava);
    if (tijelo !== null && PRENOSI.has(ime)) imena.push(...imenaAnimacija(tijelo));
    if (/keyframes$/.test(ime ?? "")) imena.push(bezKomentara(glava).replace(/^@[\w-]+\s*/, "").trim());
  }
  return [...new Set(imena)];
}

function preimenujAnimacije(tijelo, imena, kljuc, upozori) {
  const zamijeni = (tekst) => tekst.replace(/(?<![\w-])[A-Za-z_][\w-]*(?![\w-]|\()/g, (rijec) => (imena.includes(rijec) ? `${kljuc}-${rijec}` : rijec));
  return razdvoji(tijelo, ";").map((d) => {
    const ime = /^\s*(-?-?[\w-]+)\s*:/.exec(bezKomentara(d))?.[1].toLowerCase() ?? "";
    if (/^(?:-webkit-)?animation(?:-name)?$/.test(ime)) {
      const dvotocka = nadji(d, 0, ":");
      return d.slice(0, dvotocka) + zamijeni(d.slice(dvotocka));
    }
    if (ime.startsWith("--") && zamijeni(d) !== d) upozori(`varijabla ${ime} možda nosi ime animacije koje je preimenovano`);
    return d;
  }).join(";");
}

/**
 * @param {string} css stil uzora ili odstupanja
 * @param {{ korijen: string, tijelo?: string, izvan?: string[], dokument?: string[], kljuc: string, fontovi?: "izostavi" | "zadrzi", url?: "zadrzi", animacije?: string[], izostavi?: { selektor: string, svojstvo: string, razlog: string }[] }} postavke
 *   izostavi  deklaracije kojih u našoj inačici nema; selektor je cijeli popis ispred {
 *   korijen   klasa elementa koji zamjenjuje :root i html
 *   tijelo    klasa elementa koji zamjenjuje body, kad to nije isti element
 *   izvan     klase dijaloga i ladica koji se crtaju izvan korijena (portal)
 *   dokument  atributi koje aplikacija drži na <html>; zadano ["data-theme"]
 *   kljuc     prefiks imena animacija
 *   animacije imena iz osnovne datoteke, kad se ograđuju odstupanja
 */
export function ogradi(css, postavke) {
  const o = { izvan: [], izostavi: [], dokument: ["data-theme"], ...postavke, tijelo: postavke.tijelo ?? postavke.korijen };
  for (const s of [o.korijen, o.tijelo, ...o.izvan]) if (!JEDNOSTAVAN.test(s ?? "")) greska("korijen, tijelo i izvan moraju biti jedna klasa ili jedan atribut", String(s));
  if (!/^[a-z][a-z0-9-]*$/.test(o.kljuc ?? "")) greska("kljuc mora biti kratko ime malim slovima", String(o.kljuc));
  const upozorenja = new Set();
  const upozori = (u) => upozorenja.add(u);
  const vlastite = imenaAnimacija(css);
  for (const ime of vlastite) if (!/^[A-Za-z_][\w-]*$/.test(ime) || OPCE_ANIMACIJE.has(ime.toLowerCase())) greska("ime animacije nije moguće sigurno preimenovati", ime);
  const imena = [...new Set([...vlastite, ...(o.animacije ?? [])])];
  for (const p of o.izostavi) if (!p.selektor || !p.svojstvo || !p.razlog) greska("izostavi treba selektor, svojstvo i razlog", JSON.stringify(p));
  const iskoristeno = new Set();
  const svojstva = { korijen: new Set(), tijelo: new Set() };
  let slovaNaKorijenu = false;

  const blok = (tekst) => {
    let izlaz = "";
    for (const { uvod, glava, tijelo: izvorno } of pravila(tekst)) {
      const tijelo = izvorno === null || imePravila(glava) ? izvorno : izostaviDeklaracije(glava, izvorno, o.izostavi, iskoristeno);
      izlaz += uvod;
      if (!glava) continue;
      const ime = imePravila(glava);
      if (tijelo === null) {
        if (ime !== "layer") greska("naredba nije podržana", glava);
        izlaz += `${glava};`;
      } else if (PRENOSI.has(ime)) izlaz += `${glava}{${blok(tijelo)}}`;
      else if (/keyframes$/.test(ime ?? "")) izlaz += glava.replace(/^(@[\w-]+\s+)(\S+)/, `$1${o.kljuc}-$2`) + `{${tijelo}}`;
      else if (ime === "font-face") {
        if (!o.fontovi) traziOdluku("fontovi", 'datoteka ima @font-face; odaberi "fontovi": "izostavi" ili "zadrzi"');
        if (o.fontovi === "zadrzi") izlaz += `${glava}{${tijelo}}`;
      } else if (ime) greska("pravilo nije podržano", glava);
      else {
        if (nadji(tijelo, 0, "{") >= 0) greska("ugniježđena pravila nisu podržana", glava);
        const selektori = razdvoji(bezKomentara(glava), ",").map((s) => s.trim());
        const sam = (izraz) => selektori.some((s) => izraz.test(s));
        const [naKorijenu, naTijelu] = [sam(/^(?:html|:root)(?![\w-])\S*$/i), sam(/^(?:html\s*>?\s*)?body(?![\w-])\S*$/i)];
        if (naKorijenu !== naTijelu) for (const d of deklaracije(`x{${tijelo}}`)) {
          const svojstvo = d.slice(0, d.indexOf(":")).trim().toLowerCase();
          if (!svojstvo.startsWith("--")) svojstva[naKorijenu ? "korijen" : "tijelo"].add(svojstvo);
        }
        if (naKorijenu && /(?:^|;)\s*font(?:-size)?\s*:/.test(bezKomentara(tijelo))) slovaNaKorijenu = true;
        izlaz += `${[...new Set(selektori.flatMap((s) => ogradiSelektor(s, o)))].join(", ")}{${preimenujAnimacije(tijelo, imena, o.kljuc, upozori)}}`;
      }
    }
    return izlaz;
  };

  const izlaz = blok(css);
  for (const p of o.izostavi) if (!iskoristeno.has(p)) greska("izostavljena deklaracija ne postoji u uzoru", `${p.selektor} { ${p.svojstvo} }`);
  const cist = bezKomentara(izlaz);
  if (!o.url && /url\(\s*(?!["']?(?:data:|#))/i.test(cist)) traziOdluku("url", 'datoteka ima url() izvan data:; provjeri putanje i postavi "url": "zadrzi"');
  if (slovaNaKorijenu && /\d(?:rem)\b/.test(cist)) upozori("uzor mijenja veličinu slova na :root i koristi rem; rem u aplikaciji ovisi o <html>");
  if (o.tijelo === o.korijen) {
    const isto = [...svojstva.korijen].filter((a) => [...svojstva.tijelo].some((b) => a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`)));
    if (isto.length > 0) upozori(`:root i body oba postavljaju ${isto.join(", ")}; na istom elementu pobjeđuje :root, pa zadaj zaseban "tijelo"`);
  }
  return { css: izlaz, animacije: imena, upozorenja: [...upozorenja] };
}
