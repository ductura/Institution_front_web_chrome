// Čista pravila za uzor-zivo: opis zaslona, usporedba zahtjeva, poruke i presuda. Bez preglednika.
export const ULOGE = ["student", "teacher", "institution_admin"];
const KORACI = ["klikni", "upisi", "odaberi", "ukljuci", "iskljuci", "pritisni", "cekaj"];
const POLJA = ["ime", "uloga", "putanja", "vrijednosti", "radnje", "bezRadnji", "bezUcinka", "tihaCitanja", "stanja", "opseg"];
const POLJA_RADNJE = ["ime", "pripremi", "koraci", "zahtjev", "trajno", "uTijelu"];
const ZAHTJEV = /^(GET|POST|PUT|PATCH|DELETE) \/api\/v1\/\S+$/;

/**
 * "button:Ime" ili "button:Ime [2]" (drugi po redu) ili "css:.klasa".
 * @returns {{ uloga: string, ime: string, redni: number | null }}
 */
export function kontrola(zapis) {
  const m = /^([a-z]+):(.+?)(?: \[(\d+)\])?$/su.exec(zapis ?? "");
  if (m === null || (m[3] !== undefined && Number(m[3]) < 1)) throw new Error(`kontrola „${zapis}” nije oblika uloga:ime`);
  return { uloga: m[1], ime: m[2], redni: m[3] === undefined ? null : Number(m[3]) };
}

/** Popis pogrešaka u opisu; prazan popis znači da se opis može pokrenuti. */
export function greskeOpisa(opis) {
  const g = [];
  const tekst = (v, gdje) => { if (typeof v !== "string" || v.trim() === "") g.push(`${gdje}: nedostaje tekst`); };
  const kon = (v, gdje) => { try { kontrola(v); } catch (e) { g.push(`${gdje}: ${e.message}`); } };
  const popis = (v, gdje) => { if (v === undefined) return []; if (Array.isArray(v)) return v; g.push(`${gdje}: mora biti popis`); return []; };
  const koraci = (v, gdje) => popis(v, gdje).forEach((k, i) => {
    const vrste = KORACI.filter((x) => x in k);
    if (vrste.length !== 1) return g.push(`${gdje}[${i}]: točno jedan od ${KORACI.join(", ")}`);
    if (vrste[0] === "cekaj" || vrste[0] === "pritisni") tekst(k[vrste[0]], `${gdje}[${i}]`); else kon(k[vrste[0]], `${gdje}[${i}]`);
    if (vrste[0] === "upisi") tekst(k.tekst, `${gdje}[${i}].tekst`);
    if (vrste[0] === "odaberi") tekst(k.vrijednost, `${gdje}[${i}].vrijednost`);
  });
  if (typeof opis !== "object" || opis === null) return ["opis nije objekt"];
  for (const k of Object.keys(opis)) if (!POLJA.includes(k)) g.push(`nepoznato polje „${k}”`);
  tekst(opis.ime, "ime");
  if (!ULOGE.includes(opis.uloga)) g.push(`uloga: jedna od ${ULOGE.join(", ")}`);
  if (typeof opis.putanja !== "string" || !opis.putanja.startsWith("/") || opis.putanja.startsWith("/aplikacija")) g.push("putanja: počinje s / i ne sadrži /aplikacija");
  for (const [k, v] of Object.entries(opis.vrijednosti ?? {})) if (!v?.iz?.startsWith("/api/v1/") || !v.polje) g.push(`vrijednosti.${k}: treba iz (/api/v1/...) i polje`);
  for (const [, k] of String(opis.putanja).matchAll(/\{(\w+)\}/g)) if (!(k in (opis.vrijednosti ?? {}))) g.push(`putanja: {${k}} nije u vrijednosti`);
  const radnje = popis(opis.radnje, "radnje");
  if (opis.bezRadnji !== undefined) tekst(opis.bezRadnji, "bezRadnji");
  if (radnje.length === 0 && opis.bezRadnji === undefined) g.push("radnje: nema nijedne; zaslon koji ništa ne sprema traži bezRadnji s razlogom");
  radnje.forEach((r, i) => {
    const gdje = `radnje[${i}]`;
    for (const k of Object.keys(r)) if (!POLJA_RADNJE.includes(k)) g.push(`${gdje}: nepoznato polje „${k}”`);
    tekst(r.ime, `${gdje}.ime`);
    if (!r.koraci?.length) g.push(`${gdje}.koraci: nema nijednog`);
    koraci(r.koraci, `${gdje}.koraci`); koraci(r.pripremi, `${gdje}.pripremi`);
    if (!ZAHTJEV.test(r.zahtjev ?? "") || r.zahtjev.startsWith("GET ")) g.push(`${gdje}.zahtjev: oblik „POST /api/v1/...”, * za jedan dio putanje`);
    const t = r.trajno ?? {};
    if (("tekst" in t) === ("kontrola" in t)) g.push(`${gdje}.trajno: ili tekst ili kontrola`);
    else if ("tekst" in t) tekst(t.tekst, `${gdje}.trajno.tekst`);
    else { kon(t.kontrola, `${gdje}.trajno`); if (("ukljuceno" in t) === ("vrijednost" in t)) g.push(`${gdje}.trajno: uz kontrolu ide ukljuceno ili vrijednost`); }
  });
  for (const polje of ["bezUcinka", "tihaCitanja"]) popis(opis[polje], polje).forEach((x, i) => {
    if (polje === "bezUcinka") kon(x.kontrola, `${polje}[${i}]`); else if (!ZAHTJEV.test(x.zahtjev ?? "")) g.push(`${polje}[${i}].zahtjev: oblik „GET /api/v1/...”`);
    tekst(x.razlog, `${polje}[${i}].razlog`);
  });
  popis(opis.stanja, "stanja").forEach((s, i) => { tekst(s.ime, `stanja[${i}].ime`); koraci(s.koraci, `stanja[${i}].koraci`); });
  return g;
}

/** Zamjenjuje {ime} vrijednostima; nepoznato ime je pogreška, ne prazan tekst. */
export const popuni = (tekst, vrijednosti) => tekst.replace(/\{(\w+)\}/g, (_, k) => {
  if (!(k in vrijednosti)) throw new Error(`nepoznata vrijednost {${k}}`);
  return vrijednosti[k];
});

/** "courses.0.id" iz odgovora. */
export function izvuci(tijelo, polje) {
  const v = polje.split(".").reduce((o, k) => o?.[k], tijelo);
  if (typeof v !== "string" && typeof v !== "number") throw new Error(`u odgovoru nema polja ${polje}`);
  return String(v);
}

export function isti(uzorak, metoda, putanja) {
  const [m, p] = uzorak.split(" ");
  const a = p.split("/"), b = putanja.split("/");
  return m === metoda && a.length === b.length && a.every((dio, i) => dio === "*" || dio === b[i]);
}

/** Putanja bez id-jeva, da se isto čitanje prepozna u ispisu i izuzecima. */
export const bezIda = (putanja) => putanja.split("/").map((d) => (/^([0-9a-f]{8}-[0-9a-f-]{27}|[0-9a-f]{32,})$/i.test(d) ? "*" : d)).join("/");

const GRESKA = /(^|[^\p{L}])(nije|nisu|nismo|ne mo[žg]|pogrešk|grešk|nedostup|neuspje|(nema|nemate) (prav|ovlast|pristup)|prekinut|izgubljen|bez (veze|mreže)|izvan mreže)/iu;
const USPJEH = /(^|[^\p{L}])(spremljen|poslan|objavljen|uspješn|zabilježen|dodan)[\p{L}]*/iu;
const PONOVI = /ponov|pokušaj|osvježi|provjeri popis/iu;
/** „Još nije objavljeno” opisuje prazno stanje, ne kvar. */
export const jeGreska = (redak) => GRESKA.test(redak) && !/(^|[^\p{L}])još [^.,;]*ni(je|su) (?!dostup)/iu.test(redak);
export const jeUspjeh = (redak) => USPJEH.test(redak) && !GRESKA.test(redak);
export const jePonovi = (ime) => PONOVI.test(ime);
const redci = (t) => t.split("\n").map((r) => r.trim()).filter(Boolean);
export function noviRedci(prije, poslije) { const p = new Set(redci(prije)); return redci(poslije).filter((r) => !p.has(r)); }

/**
 * Kaže li zaslon da čitanje nije uspjelo. Upozorenje ili rečenica koja stoji i kad je sve u redu (ili kad podataka
 * nema) nije poruka o grešci.
 */
export const kazeGresku = (sad, ...inace) => noviRedci(inace.map((s) => s.tekst).join("\n"), sad.tekst).some(jeGreska)
  || sad.upozorenja.some((u) => !inace.some((s) => s.upozorenja.includes(u)));

/** Zašto se radnja ne može dokazati iz stanja prije nje; null kad se može. Nepročitano stanje nije „ne vrijedi”. */
export const zastoPrije = (vrijedi) => (vrijedi === true ? "vrijedi i prije radnje, pa provjera ne bi ništa dokazala; dodaj {jedinstveno} ili pripremi"
  : vrijedi === null ? "ne može se pročitati prije radnje (kontrole nema, nije jedina ili nema stanje), pa promjena ne bi bila dokazana" : null);

/** Onemogućene i već odabrane kontrole nisu ispitane; ako drugih nema, provjera kontrola nije izvedena. */
export const ispitanoKontrola = ({ zive, poveznice, izuzete }) => zive + poveznice + izuzete > 0;

const DUGO = " Vrlo dugi naziv koji se mora prelomiti: đački šaputavci Najneprotumačivijegaprekograničnoga";
/** Isti odgovor s dugim imenima i naslovima; id-jevi, oznake i datumi ostaju. */
export function produlji(v, kljuc = "") {
  if (Array.isArray(v)) return v.map((x) => produlji(x, kljuc));
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, produlji(x, k)]));
  return typeof v === "string" && v !== "" && /(^|[a-z])(name|title)$/i.test(kljuc) ? (v + DUGO).slice(0, 118) : v;
}

/**
 * Presuda iz zapisa provjera. „U redu” samo kad je nešto stvarno izvedeno, ništa nije ostalo nedosegnuto
 * i nema nalaza; uz lažni API trajnost nikad nije dokazana.
 */
export function presuda({ provjera, posluzitelj, izvedeno, ocekivano, nalazi, neprovjereno, napomena = 0, radnji }) {
  if (nalazi.length > 0) return { ok: false, tekst: `NALAZI: ${nalazi.length}${neprovjereno.length ? `, neprovjereno: ${neprovjereno.length}` : ""}` };
  if (izvedeno === 0 || izvedeno < ocekivano || neprovjereno.length > 0) return { ok: false, tekst: `NEPOTPUNO: izvedeno ${izvedeno} od ${ocekivano} provjera, neprovjereno: ${neprovjereno.length}. Ovo nije prolaz.` };
  const uz = napomena > 0 ? `; pročitaj i napomene (${napomena})` : "";
  if (provjera === "stanja") return { ok: true, tekst: `U REDU za ispitana stanja (${izvedeno}), uz lažni API${uz}` };
  if (radnji === 0) return { ok: true, tekst: `KONTROLE U REDU (${izvedeno}); zaslon po opisu ništa ne sprema, trajnost nije ispitivana${uz}` };
  if (posluzitelj !== "stog") return { ok: true, tekst: `ZAHTJEVI U REDU (${izvedeno}), TRAJNOST NIJE DOKAZANA: lažni API ne sprema. Pokreni bez --lazni na stogu${uz}` };
  return { ok: true, tekst: `U REDU (${izvedeno}): spremljeno je na stvarnom poslužitelju i vidi se u praznom pregledniku${uz}` };
}

/** Isti nalaz na više mjesta („mjesto » tekst”) ispisuje se jednom, s popisom mjesta. */
export function sazmi(popis) {
  const po = new Map();
  for (const x of popis) { const [gdje, ...t] = x.split(" » "); const k = t.length ? t.join(" » ") : x; po.set(k, [...(po.get(k) ?? []), ...(t.length ? [gdje] : [])]); }
  return [...po].sort(([a], [b]) => a.localeCompare(b, "hr")).map(([t, gdje]) => { const g = [...new Set(gdje)].sort(); return g.length === 0 ? t : `${t} [${g.slice(0, 12).join("; ")}${g.length > 12 ? `; još ${g.length - 12}` : ""}]`; });
}
