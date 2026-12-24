// Sam nalazi kontrole uzora i na obje strane izvodi istu radnju: prelazak mišem, klik, upis, tipke, Tab, označavanje,
// klizanje i promjenu širine. Svako novo stanje daje nove kontrole, dok ima neispitanih ili do granice.
import { Nedosegnuto, nakonPada, preglednikPao } from "./par.mjs";
import { precaci } from "./stablo.mjs";

const STRELICE = new Set(["tab", "menuitem", "menuitemradio", "menuitemcheckbox", "option", "radio", "treeitem", "slider"]);
const UVIJEK = ["Escape", "Enter", "Space", "ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft", "Home", "End", "PageDown"];
/** Riječ koje u oglednim radovima ima, pa pretraga daje rezultate. */
const UPIS = "rad";
/** Od skupine jednakih redaka veće od `skupina` potpuno se ispituje `uzorak` njih, a ostali samo klikom. */
export const GRANICE = { kontrola: 500, dubina: 4, skupina: 8, uzorak: 4, tab: 400, prelazaka: 400, pokusaja: 300 };

/** Od elemenata istog oblika na koje djeluju ista pravila obiju strana ispituje se uzorak, kao i kod dugih popisa kontrola. */
class Uzorak {
  #skupine = new Map(); #zauzeti = new Set();
  constructor(granice) { this.granice = granice; }
  /** Koje elemente iz popisa treba ispitati. `samoPitaj` ništa ne pamti. */
  uzmi(popis, samoPitaj = false) {
    const { granice } = this;
    const [skupine, zauzeti] = samoPitaj ? [new Map(this.#skupine), new Set(this.#zauzeti)] : [this.#skupine, this.#zauzeti];
    const dostupni = popis.filter((x) => !x.nedostupna && x.izuzeta < 0);
    const velicina = new Map();
    for (const x of dostupni) velicina.set(x.skupina, (velicina.get(x.skupina) ?? 0) + 1);
    const ishod = { uzeti: [], izostavljeni: [], preko: [] };
    for (const x of dostupni) {
      if (zauzeti.has(x.kljuc)) continue;
      const n = skupine.get(x.skupina) ?? 0;
      if (n >= (velicina.get(x.skupina) > granice.skupina ? granice.uzorak : granice.skupina)) { ishod.izostavljeni.push(x); continue; }
      if (zauzeti.size >= granice.prelazaka) { ishod.preko.push(x); continue; }
      skupine.set(x.skupina, n + 1);
      zauzeti.add(x.kljuc);
      ishod.uzeti.push(x);
    }
    return ishod;
  }
}

export class Pokrivenost {
  ispitane = new Map(); srodne = new Set(); kratke = new Set(); preskocene = new Map(); radnji = 0; tipke = new Set(); prekidi = new Set(); nedosegnuto = new Set(); stanja = []; tabova = 0;
  /** Elementi koji nisu kontrole, a mijenja ih miš: ispitani, i po skupini oni koji se nisu dali ispitati. */
  prelasci = new Set(); prelaziSkupine = new Set(); prelaziManjka = new Map(); prelaziUzorkom = new Set(); prelaziIzuzeti = new Map();
  /** Skupine elemenata na kojima je klik pokušan jer radnju sluša netko izvana, i koliko ih je reagiralo. */
  pokusane = new Set(); reagirale = new Set();
  preskoci(k, razlog) { if (!this.ispitane.has(k.kljuc)) this.preskocene.set(k.kljuc, { opis: k.opis, razlog, srodna: k.srodna }); }
  ispitana(k) { this.ispitane.set(k.kljuc, k.opis); this.srodne.add(k.srodna); this.preskocene.delete(k.kljuc); }
}

/** Kontrole i ostali elementi koje mijenja miš, iz zadnjeg popisa. Kontrola nosi i podatak mijenja li je pritisak. */
async function procitaj(par, p) {
  const [kontrole, { popis, manjka }] = [await par.A.kontrole(), await par.osjetljivi()];
  for (const x of manjka) p.nedosegnuto.add(x);
  const po = new Map(popis.map((x) => [x.broj, x]));
  const brojevi = new Set(kontrole.map((k) => k.broj));
  return {
    pokusaji: await par.pokusaji(kontrole), kontrole: kontrole.map((k) => ({ ...k, pritisak: po.get(k.broj)?.active ?? false })), prelazi: popis.filter((x) => !brojevi.has(x.broj)),
  };
}

/** Element po ključu: kontrola, ili element koji nije kontrola, a reagira na klik. */
async function poKljucu(par, kljuc) {
  const kontrole = await par.A.kontrole();
  return (kljuc.includes("¦pokušaj¦") ? await par.pokusaji(kontrole) : kontrole).find((x) => x.kljuc === kljuc);
}

/** Jedan par stranica koji redom izvodi zadatke; pamti u kojem je stanju da ga ne otvara iznova bez potrebe. */
class Radnik {
  par = null; stanje = null; osnovno = [];
  constructor(otvori, prijavi, p) { Object.assign(this, { otvori, prijavi, p }); }
  async zatvori() { const par = this.par; this.par = null; await par?.zatvori(); }

  /** Otvara obje strane iznova i ponavlja put do stanja. */
  async dovedi(stanje) {
    await this.zatvori();
    const par = (this.par = await this.otvori());
    await par.snimi(true);
    for (const k of stanje.put) {
      const naUzoru = await poKljucu(par, k.kljuc);
      const nas = naUzoru && par.par.get(naUzoru.broj);
      if (!nas) throw new Nedosegnuto(`put do stanja „${stanje.ime}”: kontrole više nema ${naUzoru ? "kod nas" : "na uzoru"}`);
      const neuspjeh = await par.korak([k.radnja, { broj: naUzoru.broj }, ...k.ulaz], [k.radnja, { broj: nas.broj }, ...k.ulaz], true);
      if (neuspjeh) throw new Nedosegnuto(`put do stanja „${stanje.ime}” kod nas: ${neuspjeh}`);
      await par.snimi(true);
    }
    this.stanje = stanje;
    this.osnovno = [par.a.ponasanje, par.b.ponasanje];
  }
  async vrati(stanje) {
    if (!this.par || this.stanje !== stanje || this.par.a.ponasanje !== this.osnovno[0] || this.par.b.ponasanje !== this.osnovno[1]) await this.dovedi(stanje);
  }

  /** Jedna radnja i usporedba nakon nje. */
  async izvedi(naziv, korak, element) {
    const { par, p, stanje } = this;
    const nas = element && par.par.get(element.broj);
    if (element && !nas) throw new Nedosegnuto(`${element.opis} nema para kod nas`);
    p.radnji++;
    const neuspjeh = await par.korak(element ? [korak[0], { broj: element.broj }, ...korak.slice(1)] : korak, element ? [korak[0], { broj: nas.broj }, ...korak.slice(1)] : korak);
    const razlike = await par.usporedi({ radnja: naziv, element, neuspjeh });
    const gdje = `${stanje.ime ? `${stanje.ime} › ` : ""}${naziv}${element ? ` na ${element.opis}` : ""}`;
    await this.prijavi(razlike, gdje, par);
    return { promjena: par.promjena[0], razisloSe: neuspjeh !== null || par.promjena[0] !== par.promjena[1], gdje };
  }
  /** Brojevi elemenata vrijede do idućeg popisa, pa se kontrola nakon promjene traži ponovno. */
  async ponovno(k) { return (await this.par.A.kontrole()).find((x) => x.kljuc === k.kljuc && !x.nedostupna) ?? null; }
}

const nedohvatljivo = (e) => e instanceof Nedosegnuto && /prekriven|nije vidljiv/.test(e.message);

/** Sve što se radi s jednom kontrolom u jednom stanju. Vraća nova stanja koja su iz toga nastala. */
async function ispitaj(r, stanje, k0) {
  const nova = [];
  await r.vrati(stanje);
  const radi = async (naziv, korak) => { const k = await r.ponovno(k0); return k ? r.izvedi(naziv, korak, k) : null; };
  const zapamti = async (gdje, put) => {
    if (r.par.a.mjesto.startsWith("otvoreno")) return;
    nova.push({ ime: gdje, put: [...stanje.put, put], znak: r.par.a.ponasanje, ...await procitaj(r.par, r.p) });
  };
  const dalje = async (naziv, korak) => {
    // Izgled dok je tipka miša pritisnuta (:active); klik koji slijedi tu istu tipku pušta.
    const pritisak = k0.pritisak && korak[0] === "klik" ? await radi("pritisak", ["pritisak"]) : null;
    const i = await radi(naziv, korak);
    if (!i || !(i.promjena || pritisak?.promjena) || i.razisloSe || pritisak?.razisloSe) return;
    await zapamti(i.gdje, { radnja: korak[0], kljuc: k0.kljuc, skupina: k0.skupina, ulaz: korak.slice(1) });
    // Poruke koje nestaju i odgođene radnje.
    await r.izvedi(`${naziv}, 5 s poslije`, ["vrijeme", 5000]);
    await r.izvedi(`${naziv}, Esc`, ["tipka", "Escape"]);
  };
  const uz = async (tipke) => { for (const t of tipke) await r.izvedi(`${t} na ${k0.opis}`, ["tipka", t]); };
  if (k0.oznaka !== "label") {
    try { await radi("mišem", ["mis"]); } catch (e) {
      // Poveznica „Na rad” vidi se tek u fokusu: do kontrole koju miš ne može dohvatiti dolazi se tipkovnicom.
      if (!nedohvatljivo(e)) throw e;
      await r.dovedi(stanje);
      await radi("fokus", ["fokus"]);
      const i = await r.izvedi(`Enter na ${k0.opis}`, ["tipka", "Enter"]);
      if (i.promjena && !i.razisloSe) await r.izvedi(`Enter na ${k0.opis}, Esc`, ["tipka", "Escape"]);
      return nova;
    }
  }
  if (k0.onemogucena) return nova;
  if (k0.upis) {
    await radi("klik", ["klik"]);
    const i = await r.izvedi(`upis u ${k0.opis}`, ["tipkaj", UPIS]);
    if (i.promjena && !i.razisloSe) await zapamti(i.gdje, { radnja: "upis", kljuc: k0.kljuc, skupina: k0.skupina, ulaz: [UPIS] });
    await uz(["Enter", "Escape"]);
  } else if (k0.oznaka === "select") {
    await radi("fokus", ["fokus"]);
    await radi("odabir druge mogućnosti", ["odaberi", 1]);
  } else if (k0.vrsta === "range" || k0.uloga === "slider") {
    await radi("klik", ["klik"]);
    await uz(["ArrowRight", "Home", "End"]);
    await radi("povlačenje", ["povuci", -60, 0]);
  } else await dalje("klik", ["klik"]);
  if (k0.slusa.includes("dblclick")) { await r.vrati(stanje); await dalje("dvoklik", ["dvoklik"]); }
  if (k0.slusa.includes("contextmenu")) { await r.vrati(stanje); await dalje("desni klik", ["desni"]); }
  if (k0.hvat || k0.slusa.includes("dragstart")) { await r.vrati(stanje); await radi("povlačenje", ["povuci", 60, 20]); }
  if (!k0.nativna && k0.oznaka !== "label" && (k0.slusa.includes("click") || k0.slusa.includes("keydown") || k0.uloga)) for (const t of ["Enter", "Space"]) { await r.vrati(stanje); await radi("fokus", ["fokus"]); await uz([t]); }
  if (STRELICE.has(k0.uloga)) { await r.vrati(stanje); await radi("fokus", ["fokus"]); await uz(["ArrowRight", "ArrowDown", "Home", "End"]); }
  return nova;
}

/** Ostali redci dugog popisa: jedan klik i usporedba, bez istraživanja onoga što otvore. */
async function samoKlik(r, stanje, k0) {
  const bezKlika = k0.onemogucena || k0.upis || k0.oznaka === "select" || k0.oznaka === "label";
  await r.vrati(stanje);
  const k = await r.ponovno(k0);
  if (!k) throw new Nedosegnuto("kontrole više nema");
  try { await r.izvedi(...(bezKlika ? ["mišem", ["mis"]] : ["klik", ["klik"]]), k); } catch (e) {
    if (!nedohvatljivo(e)) throw e;
    await r.dovedi(stanje);
    const opet = await r.ponovno(k0);
    if (!opet) throw e;
    await r.izvedi("fokus", ["fokus"], opet);
    if (!bezKlika) await r.izvedi(`Enter na ${k0.opis}`, ["tipka", "Enter"]);
  }
}

/** Miš iznad elemenata koji nisu kontrole i, ako ih mijenja, pritisak. Bez istraživanja: mjeri se samo izgled. */
async function prijedi(r, stanje, elementi) {
  const { p } = r;
  let [zaPar, popis] = [null, null];
  for (const e of elementi) {
    await r.vrati(stanje);
    if (zaPar !== r.par) [zaPar, popis] = [r.par, new Map((await r.par.osjetljivi()).popis.map((x) => [x.kljuc, x]))];
    const x = popis.get(e.kljuc);
    if (!x) { p.prelaziManjka.set(e.skupina, `${e.opis}: nakon ponovnog otvaranja ga nema`); continue; }
    try {
      await r.izvedi("mišem", ["mis"], x);
      if (e.active) { await r.izvedi("pritisak", ["pritisak"], x); await r.izvedi("otpuštanje", ["otpusti"]); }
      p.prelasci.add(e.kljuc);
      p.prelaziSkupine.add(e.skupina);
    } catch (greska) {
      if (!(greska instanceof Nedosegnuto)) throw greska;
      // Element koji propušta miš, a nema dijela koji ga hvata, korisnik ne može dotaknuti.
      if (!(e.bezMisa && nedohvatljivo(greska))) p.prelaziManjka.set(e.skupina, `${e.opis}: ${greska.message}`);
      // Miš je na dvjema stranama možda na različitom mjestu.
      r.stanje = null;
    }
  }
}

/**
 * Klik (i prelazak) na elemente koji nisu kontrole, jer radnju sluša `document`, `window` ili okvir oko njih. Skupina koja
 * reagira novim stanjem ispituje se cijela, po jedan klik na svaki element, a stanje se istražuje dalje.
 */
async function pokusaj(r, stanje, elementi, poznato) {
  const nova = [];
  const { p } = r;
  let [zaPar, popis] = [null, null];
  const nadji = async (kljuc) => {
    await r.vrati(stanje);
    if (zaPar !== r.par) [zaPar, popis] = [r.par, await r.par.pokusaji(await r.par.A.kontrole())];
    return popis.find((x) => x.kljuc === kljuc);
  };
  /** Prelazak pa klik, svaki iz istog stanja: i kad prelazak promijeni zaslon, klik se svejedno pokuša. */
  const probaj = async (kljuc, nakon = async () => {}) => {
    for (const [naziv, radnja] of [["mišem", "misTocno"], ["klik", "klikTocno"]]) {
      const x = await nadji(kljuc);
      if (!x) return;
      if (radnja === "misTocno" ? !x.mis : x.mis && !x.klik) continue;
      let i;
      try { i = await r.izvedi(naziv, [radnja], x); } catch (e) {
        // Element bez ijedne svoje točke (cijelog ga prekrivaju njegova djeca) miš ne pogađa izravno.
        if (!nedohvatljivo(e)) throw e;
        r.stanje = null;
        return;
      }
      await nakon(i, radnja);
    }
  };
  for (const e of elementi) {
    let imaNovo = false;
    await probaj(e.kljuc, async (i, radnja) => {
      p.pokusane.add(e.skupina);
      if (!i.promjena || i.razisloSe || r.par.a.mjesto.startsWith("otvoreno")) return;
      p.reagirale.add(e.skupina);
      if (poznato(r.par.a.ponasanje)) return;
      imaNovo = true;
      nova.push({ ime: i.gdje, put: [...stanje.put, { radnja, kljuc: e.kljuc, skupina: e.skupina, ulaz: [] }], znak: r.par.a.ponasanje, ...await procitaj(r.par, p) });
    });
    if (!imaNovo) continue;
    await nadji(e.kljuc);
    for (const x of popis.filter((y) => y.skupina === e.skupina && y.kljuc !== e.kljuc)) await probaj(x.kljuc);
  }
  return nova;
}

/** Radnje koje ne pripadaju jednoj kontroli: prečaci, označavanje teksta, klizanje i promjena širine. */
async function cijeliZaslon(r, stanje, p) {
  const poslovi = [];
  const { izvori, necitljivih } = await r.par.A.skripte();
  if (necitljivih > 0) p.nedosegnuto.add(`prečaci: ${necitljivih} skripti uzora nije pročitano`);
  const slovne = precaci(izvori).map((t) => (t === " " ? "Space" : t));
  const uzCtrl = izvori.some((t) => /ctrlKey|metaKey/.test(t)) ? slovne.filter((t) => t.length === 1).map((t) => `Control+${t}`) : [];
  for (const t of new Set([...UVIJEK, ...slovne, ...uzCtrl])) {
    p.tipke.add(t);
    poslovi.push(async (w) => { const i = await w.izvedi(`tipka ${t}`, ["tipka", t]); if (i.promjena && !i.razisloSe) await w.izvedi(`tipka ${t}, Esc`, ["tipka", "Escape"]); });
  }
  // Naslov i odlomak ne moraju imati iste alate, pa se označava prvi tekst i po jedan od najduljih različitog oblika.
  const tekstovi = [];
  const obidi = (n) => { if (n.vidljiv && n.tekst.length > 15) tekstovi.push(n); n.djeca.forEach(obidi); };
  for (const k of await r.par.A.stabla()) if (k) obidi(k);
  const oblik = (n) => `${n.oznaka}.${n.klase.join(".")}`;
  const najdulji = tekstovi.toSorted((a, b) => b.tekst.length - a.tekst.length).filter((n, i, svi) => svi.findIndex((x) => oblik(x) === oblik(n)) === i).slice(0, 3);
  for (const n of new Set([...tekstovi.slice(0, 1), ...najdulji])) {
    const tekst = { broj: n.broj, opis: `${n.oznaka} „${n.tekst.slice(0, 30)}”` };
    poslovi.push((w) => w.izvedi("dvoklik na tekst", ["dvoklik"], tekst), (w) => w.izvedi("desni klik na tekst", ["desni"], tekst));
    poslovi.push(async (w) => {
      const i = await w.izvedi("označavanje teksta", ["oznaci"], tekst);
      if (!i.promjena || i.razisloSe) return;
      // Alati uz označeni tekst nestaju s klikom, pa svaki dobiva svoje označavanje.
      for (const k of (await w.par.A.kontrole()).filter((x) => !x.nedostupna && x.izuzeta < 0 && !stanje.kontrole.some((y) => y.kljuc === x.kljuc && !y.nedostupna))) {
        await w.dovedi(stanje);
        await w.izvedi("označavanje teksta", ["oznaci"], tekst);
        const isti = await w.ponovno(k);
        if (!isti) { p.nedosegnuto.add(`označavanje teksta › ${k.opis}: nakon ponovnog označavanja nije dostupno`); continue; }
        try { await w.izvedi("označavanje teksta › klik", ["klik"], isti); } catch (e) {
          if (!nedohvatljivo(e)) throw e;
          // Alat koji na uskom zaslonu izlazi iz vidnog polja dohvatljiv je samo tipkovnicom.
          await w.dovedi(stanje);
          await w.izvedi("označavanje teksta", ["oznaci"], tekst);
          const opet = await w.ponovno(k);
          if (!opet) { p.nedosegnuto.add(`označavanje teksta na ${tekst.opis} › ${k.opis}: ${e.message}`); continue; }
          await w.izvedi("označavanje teksta › fokus", ["fokus"], opet);
          await w.izvedi(`označavanje teksta › Enter na ${k.opis}`, ["tipka", "Enter"]);
        }
        p.ispitana(k);
        await w.izvedi(`označavanje teksta › klik na ${k.opis}, Esc`, ["tipka", "Escape"]);
      }
    });
  }
  for (const s of [{ broj: "0:0", opis: "stranica" }, ...await r.par.A.pomicni()]) for (const [koliko, dy] of [["malo", 500], ["do kraja", 200_000]]) poslovi.push((w) => w.izvedi(`klizanje ${koliko}`, ["kotac", dy], s));
  poslovi.push(async (w) => { for (const sirina of [1050, 700, 400, 1440]) await w.izvedi(`promjena širine na ${sirina}`, ["velicina", sirina]); await w.zatvori(); });
  return poslovi;
}

/**
 * Obilazi zaslon razinu po razinu. Popis zadataka razine slaže se redom kojim su kontrole u dokumentu, a tek onda se
 * dijeli radnicima, pa ishod ne ovisi o tome tko je prije gotov.
 * @param {{ otvori: () => Promise<any>, prijavi: (razlike: any[], gdje: string, par: any) => Promise<any>, p: Pokrivenost, granice: typeof GRANICE, preskoci: { selektor: string, razlog: string }[], javi: (t: string) => void, radnika: number, mjesto: <T>(posao: () => Promise<T>) => Promise<T> }} ulaz
 *   `javi` ispisuje napredak, a `mjesto` čeka slobodno mjesto među svim otvorenim parovima
 */
export async function istrazi({ otvori, prijavi, p, granice, preskoci, javi, radnika, mjesto }) {
  const skupine = new Map();
  const zauzete = new Set();
  const velicine = new Map();
  /** Najviše kontrola istog oblika: male skupine sve, a od dugih popisa jednakih redaka samo uzorak. */
  const dopusteno = (k) => ((velicine.get(k.skupina) ?? 0) > granice.skupina ? granice.uzorak : granice.skupina);
  const izbroji = (kontrole) => {
    const n = new Map();
    for (const k of kontrole) if (!k.nedostupna) n.set(k.skupina, (n.get(k.skupina) ?? 0) + 1);
    for (const [s, x] of n) velicine.set(s, Math.max(x, velicine.get(s) ?? 0));
  };
  /** Kako se kontrola ispituje: "puno", "klik" ili null kad se ne ispituje (već je ispitana ili je razlog zapisan). */
  const uzmi = (k) => {
    if (zauzete.has(k.kljuc)) return null;
    if (k.izuzeta >= 0) { p.preskoci(k, `izuzeto: ${preskoci[k.izuzeta].razlog}`); return null; }
    if (k.nedostupna) { p.preskoci(k, k.nedostupna); return null; }
    if (zauzete.size >= granice.kontrola) { p.prekidi.add(`${granice.kontrola} kontrola`); p.preskoci(k, "granica"); return null; }
    const n = skupine.get(k.skupina) ?? 0;
    skupine.set(k.skupina, n + 1);
    zauzete.add(k.kljuc);
    return n >= dopusteno(k) ? "klik" : "puno";
  };
  const uzorak = new Uzorak(granice);
  const uzmiPrelaze = (prelazi) => {
    const { uzeti, izostavljeni, preko } = uzorak.uzmi(prelazi);
    for (const x of izostavljeni) p.prelaziUzorkom.add(x.kljuc);
    for (const x of preko) { p.prekidi.add(`${granice.prelazaka} prelazaka mišem`); p.prelaziManjka.set(x.skupina, `${x.opis}: granica`); }
    for (const x of prelazi) if (x.izuzeta >= 0) p.prelaziIzuzeti.set(x.skupina, `${x.opis} (izuzeto: ${preskoci[x.izuzeta].razlog})`); else if (x.nedostupna && !p.prelaziManjka.has(x.skupina)) p.prelaziManjka.set(x.skupina, `${x.opis}: ${x.nedostupna}`);
    return uzeti;
  };
  const probane = new Set();
  /** Od elemenata istog oblika pokušava se s jednim; reagira li, `pokusaj` ide i na ostale. */
  const uzmiPokusaje = (popis) => popis.filter((x) => {
    if (probane.has(x.skupina)) return false;
    if (probane.size >= granice.pokusaja) { p.prekidi.add(`${granice.pokusaja} pokušaja klika na elemente koji nisu kontrole`); return false; }
    probane.add(x.skupina);
    return true;
  });
  /** Pad jednog zadatka ne prekida ostale, ali se uvijek bilježi. */
  const odradi = async (zadaci) => {
    const red = zadaci.map((z) => ({ ...z, pokusaj: 0 }));
    await Promise.all(Array.from({ length: Math.min(radnika, red.length) }, () => mjesto(async () => {
      const r = new Radnik(otvori, prijavi, p);
      try {
        while (red.length > 0) {
          const zadatak = red.shift();
          const { stanje, posao, k } = zadatak;
          try { await r.vrati(stanje); await posao(r); } catch (e) {
            const pao = r.par ? await r.par.pao(e) : preglednikPao(e);
            await r.zatvori().catch(() => {});
            // Zadatak koji je prekinuo pad preglednika radi se još jednom; drugi pad ostaje zapisan kao neizmjeren.
            if (pao && zadatak.pokusaj++ < 1) { red.push(zadatak); await nakonPada(); continue; }
            p.nedosegnuto.add(`${stanje.ime ? `${stanje.ime} › ` : ""}${k ? `${k.opis}: ` : ""}${String(e.message).split("\n")[0].slice(0, 200)}`);
            if (k) p.preskoci(k, "radnja nije uspjela");
          }
        }
      } finally { await r.zatvori().catch(() => {}); }
    })));
  };

  const pocetno = { ime: "", put: [], kontrole: [], prelazi: [], pokusaji: [] };
  const vidjena = new Set();
  let poslovi = [];
  await odradi([{ stanje: pocetno, posao: async (r) => { vidjena.add(r.par.a.ponasanje); Object.assign(pocetno, await procitaj(r.par, p)); poslovi = await cijeliZaslon(r, pocetno, p); } }]);
  for (let razina = [pocetno]; razina.length > 0;) {
    const zadaci = [];
    const nova = [];
    for (const [i, stanje] of razina.entries()) {
      izbroji(stanje.kontrole);
      const moje = stanje.kontrole.map((k) => [k, uzmi(k)]).filter(([, kako]) => kako);
      for (const [j, [k, kako]] of moje.entries()) zadaci.push({ stanje, k, posao: async (r) => {
        if (kako === "klik") { await samoKlik(r, stanje, k); p.kratke.add(k.kljuc); } else for (const n of await ispitaj(r, stanje, k)) nova.push([i, j, n]);
        p.ispitana(k);
      } });
      const prelazi = uzmiPrelaze(stanje.prelazi);
      for (let n = 0; n < prelazi.length; n += 12) zadaci.push({ stanje, posao: (r) => prijedi(r, stanje, prelazi.slice(n, n + 12)) });
      const probe = uzmiPokusaje(stanje.pokusaji);
      for (let n = 0; n < probe.length; n += 8) zadaci.push({ stanje, posao: async (r) => { for (const x of await pokusaj(r, stanje, probe.slice(n, n + 8), (z) => vidjena.has(z))) nova.push([i, moje.length + n, x]); } });
      // Redoslijed tipkom Tab, na početku i u svakom stanju koje donosi nove kontrole.
      if (moje.some(([, kako]) => kako === "puno")) zadaci.push({ stanje, posao: async (r) => {
        await r.dovedi(stanje);
        const t = await r.par.redoslijed(granice.tab);
        p.tabova += t.koraka;
        await prijavi(t.razlike, `${stanje.ime ? `${stanje.ime} › ` : ""}tipka Tab`, r.par);
        if (t.prekinuto) p.prekidi.add(`Tab ${granice.tab} puta: ${stanje.ime || "početno"}`);
        await r.zatvori();
      } });
    }
    zadaci.push(...poslovi.map((posao) => ({ stanje: pocetno, posao })));
    poslovi = [];
    javi(`${zadaci.length} zadataka u ${razina.length} stanja`);
    await odradi(zadaci);
    razina = [];
    for (const [, , n] of nova.sort(([a, b], [c, d]) => a - c || b - d)) {
      if (vidjena.has(n.znak)) continue;
      vidjena.add(n.znak);
      p.stanja.push({ ime: n.ime, put: n.put });
      izbroji(n.kontrole);
      const imaNovih = n.kontrole.some((k) => !k.nedostupna && k.izuzeta < 0 && !zauzete.has(k.kljuc));
      if (!imaNovih && uzorak.uzmi(n.prelazi, true).uzeti.length === 0 && !n.pokusaji.some((x) => !probane.has(x.skupina))) continue;
      if (n.put.length > granice.dubina) p.prekidi.add(`dubina ${granice.dubina}: ${n.ime}`); else razina.push(n);
    }
  }
}

/**
 * Otkrivena stanja na ostalim širinama i u drugim temama: isti put, usporedba i miš iznad svega što pravila s :hover ili
 * :active mijenjaju u tom stanju, a na ovoj kombinaciji još nije ispitano.
 */
export async function ponovi({ otvori, prijavi, stanja, p, granice }) {
  let par = null;
  let gdjeSam = null;
  let nema = 0;
  const uzorak = new Uzorak(granice);
  const manjka = new Map();
  const ime = (put) => JSON.stringify(put.map((k) => k.kljuc));
  const nadji = async (kljuc) => { const c = await poKljucu(par, kljuc); const nas = c && !c.nedostupna && par.par.get(c.broj); return nas ? [c, nas] : null; };
  /** Otvara obje strane i ponavlja put; false kad neke kontrole na ovoj širini nema. */
  const udji = async (put) => {
    gdjeSam = null;
    await par?.zatvori(); par = null; par = await otvori(); await par.snimi(true);
    for (const k of put) { const nadjen = await nadji(k.kljuc); if (!nadjen) return false; await par.korak(...nadjen.map((x) => [k.radnja, { broj: x.broj }, ...k.ulaz]), true); await par.snimi(true); }
    gdjeSam = ime(put);
    return true;
  };
  /** Miš iznad novih elemenata u stanju u kojem je par sada; na kraju je par opet u tom stanju ili je `gdjeSam` prazan. */
  const mis = async (put, stanje) => {
    const popis = (await par.osjetljivi());
    for (const x of popis.manjka) p.nedosegnuto.add(x);
    const { uzeti, preko } = uzorak.uzmi(popis.popis);
    if (preko.length > 0) p.prekidi.add(`${granice.prelazaka} prelazaka mišem`);
    if (uzeti.length === 0) return;
    const kontrole = new Set((await par.A.kontrole()).map((k) => k.broj));
    let osnovno = [par.a.ponasanje, par.b.ponasanje];
    let brojevi = new Map(popis.popis.map((x) => [x.kljuc, x]));
    const izvedi = async (naziv, korak, x) => {
      const nas = par.par.get(x.broj);
      p.radnji++;
      const neuspjeh = await par.korak([korak, { broj: x.broj }], [korak, { broj: nas.broj }]);
      await prijavi(await par.usporedi({ radnja: naziv, element: x, neuspjeh }), `${stanje ? `${stanje} › ` : ""}${naziv} na ${x.opis}`, par);
    };
    let cisto = true;
    for (const trazen of uzeti) {
      if (!cisto || par.a.ponasanje !== osnovno[0] || par.b.ponasanje !== osnovno[1]) {
        if (!await udji(put)) throw new Nedosegnuto("miš: stanje se ne može ponoviti");
        [osnovno, brojevi, cisto] = [[par.a.ponasanje, par.b.ponasanje], new Map((await par.osjetljivi()).popis.map((x) => [x.kljuc, x])), true];
      }
      const x = brojevi.get(trazen.kljuc);
      if (!x) { manjka.set(trazen.skupina, `${trazen.opis}: nakon ponovnog otvaranja ga nema`); continue; }
      try {
        await izvedi("mišem", "mis", x);
        // Kontrola se pušta sa strane, da pritisak ne postane klik; klikovi su već ispitani.
        if (x.active) { await izvedi("pritisak", "pritisak", x); await par.korak([kontrole.has(x.broj) ? "odustani" : "otpusti"]); await par.snimi(true); }
        p.prelaziSkupine.add(x.skupina);
      } catch (e) {
        if (!(e instanceof Nedosegnuto)) throw e;
        if (!(x.bezMisa && nedohvatljivo(e))) manjka.set(x.skupina, `${x.opis}: ${e.message}`);
        cisto = false;
      }
    }
    if (!cisto || par.a.ponasanje !== osnovno[0] || par.b.ponasanje !== osnovno[1]) gdjeSam = null;
  };
  try {
    for (const s of [{ put: [], ime: "" }, ...stanja]) {
      try {
        if (s.put.length === 0) { await udji([]); await mis([], ""); continue; }
        const roditelj = s.put.slice(0, -1);
        if (gdjeSam !== ime(roditelj) && !await udji(roditelj)) { nema++; continue; }
        const zadnji = s.put.at(-1);
        // Kontrola koje na ovoj širini u uzoru nema nije propust; koje nema samo kod nas već je prijavljena kao element.
        const nadjen = await nadji(zadnji.kljuc);
        if (!nadjen) { nema++; continue; }
        const osnovno = [par.a.ponasanje, par.b.ponasanje];
        p.radnji++;
        const neuspjeh = await par.korak(...nadjen.map((x) => [zadnji.radnja, { broj: x.broj }, ...zadnji.ulaz]));
        await prijavi(await par.usporedi({ radnja: "klik", element: nadjen[0], neuspjeh }), s.ime, par);
        if (!neuspjeh && !par.a.mjesto.startsWith("otvoreno") && par.a.mjesto === par.b.mjesto) {
          gdjeSam = ime(s.put);
          await mis(s.put, s.ime);
          if (gdjeSam === null) continue;
          gdjeSam = ime(roditelj);
        }
        await par.korak(["tipka", "Escape"]);
        await par.snimi(true);
        if (par.a.ponasanje !== osnovno[0] || par.b.ponasanje !== osnovno[1]) gdjeSam = null;
      } catch (e) { gdjeSam = null; if (await par?.pao(e) ?? preglednikPao(e)) throw new Error("browser has been closed"); if (!(e instanceof Nedosegnuto)) throw e; p.nedosegnuto.add(`${s.ime || "početno"}: ${e.message}`); }
    }
  } finally { await par?.zatvori().catch(() => {}); }
  for (const [skupina, x] of manjka) if (!p.prelaziSkupine.has(skupina)) p.nedosegnuto.add(`prelazak mišem preko ${x}`);
  return nema;
}
