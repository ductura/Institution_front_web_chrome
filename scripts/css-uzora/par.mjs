// Dvije strane koje idu usporedo: isti korak na obje, pa usporedba onoga što je nakon njega ostalo.
import { Strana } from "./strana.mjs";
import { opis, ostaciUzora, usporediPokrenute, usporediStabla, uzrociStila } from "./stablo.mjs";

/** Stanje do kojeg se nije došlo: nije razlika, ali ni dokaz jednakosti. */
export class Nedosegnuto extends Error {}

/** Pad preglednika ili stranice: nije razlika ni svojstvo stranice, pa se isti posao smije ponoviti. */
export const preglednikPao = (e) => /has been closed|page crashed|target crashed|browser has disconnected|failed to open a new tab/i.test(String(e?.message));

/** Preglednik koji se gasi još se neko vrijeme javlja kao povezan, pa bi odmah ponovljen posao pao na istom. */
export const nakonPada = () => zastoj(1000);

const poruka = (e) => String(e.message ?? e).split("\n")[0].slice(0, 160);
const zastoj = (ms) => new Promise((r) => { setTimeout(r, ms); });

export class Par {
  /**
   * @param {{ preglednik: any, o: any, u: { sirina: number, tema: string, mirno: boolean }, sat: number, probni: string[], funkcije?: Map<string, boolean>, zbroj: { parova: number, mjerenja: number, koraka: number, korijeni: Set<number> } }} ulaz
   */
  static async otvori(ulaz) {
    const p = new Par();
    p.svojstva = new Set();
    Object.assign(p, ulaz);
    const { o, u } = ulaz;
    const odstupanja = o.odstupanja.map((x) => x.selektor ?? null);
    const ishodi = await Promise.allSettled([
      Strana.otvori(p.preglednik, o.uzor, u, { korijeni: o.korijeni.map((k) => k[0]), omotaci: [], odstupanja, nazivi: {}, kljuc: null, preskoci: o.preskoci.map((x) => x.selektor) }, p.sat, p.funkcije),
      Strana.otvori(p.preglednik, o.nas, u, { korijeni: o.korijeni.map((k) => k[1]), omotaci: o.omotaci.map((x) => x.selektor), odstupanja, nazivi: o.nazivi, kljuc: o.kljuc ?? null, preskoci: o.preskoci.map((x) => x.selektor) }, p.sat, undefined, { popis: o.ocekivaniOdgovori, dogodilo: p.dogodilo }),
    ]);
    const pao = ishodi.findIndex((i) => i.status === "rejected");
    if (pao >= 0) {
      for (const i of ishodi) if (i.status === "fulfilled") await i.value.zatvori().catch(() => {});
      throw new Nedosegnuto(`${pao === 0 ? "uzor" : "naš zaslon"} se nije otvorio: ${poruka(ishodi[pao].reason)}`);
    }
    [p.A, p.B] = ishodi.map((i) => i.value);
    return p;
  }

  /** Je li greška posljedica pada preglednika; dok se gasi, javljaju se i sasvim druge greške. */
  async pao(e) { if (!preglednikPao(e)) await zastoj(200); return preglednikPao(e) || !this.A.ziva || !this.B.ziva; }

  async zatvori() { await Promise.all([this.A?.zatvori(), this.B?.zatvori()]); }

  /**
   * Izvodi korak na obje strane. Korak koji ne uspije na uzoru je pogreška u popisu koraka; onaj koji ne uspije samo
   * kod nas je razlika i vraća se kao tekst. `ponavljanje` je već izmjeren korak na putu do stanja: koliko ih treba
   * ovisi o rasporedu posla, pa se ne broji.
   */
  async korak(naUzoru, kodNas = naUzoru, ponavljanje = false) {
    if (!ponavljanje) this.zbroj.koraka++;
    const [a, b] = await Promise.allSettled([this.A.korak(naUzoru), this.B.korak(kodNas)]);
    if (a.status === "rejected" || b.status === "rejected") {
      // Dok se preglednik gasi, element se čini nevidljivim prije nego što se gašenje javi.
      if (await this.pao(null)) throw new Error("preglednik: browser has been closed");
    }
    if (a.status === "rejected") throw new Nedosegnuto(`korak ${naUzoru[0]} na uzoru: ${poruka(a.reason)}`);
    // Pad preglednika kod nas nije ponašanje našeg zaslona.
    if (b.status === "rejected" && preglednikPao(b.reason)) throw b.reason;
    return b.status === "rejected" ? poruka(b.reason) : null;
  }

  /**
   * Snima obje strane i sparuje elemente. `promjena` kaže je li se ponašanje ili sadržaj promijenio od zadnjeg snimanja.
   * `bezStila` je za ponavljanje već uspoređenog puta: treba samo sparivanje, a stil je najskuplji dio.
   */
  async snimi(bezStila = false) {
    const prije = [this.a, this.b];
    // Obje strane čitaju isti popis: svojstvo koje postavlja samo jedna strana upravo je razlika.
    const poznata = [...this.svojstva];
    for (const nova of await Promise.all([this.A.novaSvojstva(poznata), this.B.novaSvojstva(poznata)])) for (const k of nova) this.svojstva.add(k);
    const svojstva = [...this.svojstva].sort();
    [this.a, this.b] = await Promise.all([this.A.snimi(svojstva, bezStila), this.B.snimi(svojstva, bezStila)]);
    this.promjena = [this.a, this.b].map((s, i) => prije[i] !== undefined && prije[i].ponasanje !== s.ponasanje);
    this.a.nadjeni.forEach((n, i) => { if (n) this.zbroj.korijeni.add(i); });
    const razlike = [];
    // Jednak sažetak znači jednake elemente istim redom, pa element ima isti broj na obje strane.
    if (this.a.zbroj === this.b.zbroj) { this.par = { get: (broj) => ({ broj }) }; this.zbroj.parova += this.a.elemenata; return razlike; }
    this.par = new Map();
    const [x, y] = await Promise.all([this.A.stabla(), this.B.stabla()]);
    for (const [i, a] of x.entries()) {
      const b = y[i];
      if (!a && !b) continue;
      if (!a || !b) { razlike.push({ vrsta: "element", uzor: a, nas: b, svojstvo: a ? "nema kod nas" : "nema u uzoru", prije: a ? opis(a) : "", poslije: b ? opis(b) : "" }); continue; }
      const r = usporediStabla(a, b);
      this.zbroj.parova += r.parova;
      for (const [broj, par] of r.par) this.par.set(broj, par);
      razlike.push(...r.razlike);
      const puni = [];
      for (let p = 0; p < r.stilovi.length; p += 200) {
        const dio = r.stilovi.slice(p, p + 200);
        const [s, t] = await Promise.all([this.A.stilovi(dio.map((d) => d.uzor.broj)), this.B.stilovi(dio.map((d) => d.nas.broj))]);
        dio.forEach((d, n) => puni.push({ ...d, ...samoRazlicito(s[n], t[n]) }));
      }
      razlike.push(...uzrociStila(puni));
    }
    return razlike;
  }

  /** Element uzora po broju, za ispis i za dogovorena odstupanja. */
  async cvor(strana, broj) {
    let nadjen = null;
    const trazi = (n) => { if (n.broj === broj) nadjen = n; else if (!nadjen) for (const d of n.djeca) trazi(d); };
    if (broj !== null) for (const k of await strana.stabla()) if (k && !nadjen) trazi(k);
    return nadjen;
  }

  /**
   * Sve razlike nakon koraka.
   * @param {{ radnja?: string, element?: any, neuspjeh?: string | null }} [korak]  što je izvedeno i na čemu
   */
  async usporedi({ radnja, element = null, neuspjeh = null } = {}) {
    this.zbroj.mjerenja++;
    let razlike = await this.snimi();
    const { a, b } = this;
    for (const [strana, s] of [["na uzoru", a], ["kod nas", b]]) for (const x of s.izvan) this.zbroj.izvan?.add(`${strana} se izvan korijena pojavljuje ${x}`);
    const ostaci = this.probni.length > 0 && !b.mjesto.startsWith("otvoreno") ? ostaciUzora(await this.B.vidljiviTekst(), this.probni) : [];
    // Radnja je napustila zaslon: uspoređuje se kamo, a ne druga stranica.
    if (a.mjesto === b.mjesto && a.mjesto.startsWith("otvoreno")) return ostaci;
    const uzorov = element ? await this.cvor(this.A, element.broj) ?? { ...element, klase: null, odstupanja: [] } : null;
    const zapisi = (vrsta, svojstvo, prije, poslije, cvor = uzorov) => razlike.push({ vrsta, uzor: cvor, nas: null, svojstvo, prije, poslije });
    if (neuspjeh) zapisi("ponašanje", radnja, "izvedivo", neuspjeh);
    // Ako se elementu već razlikuje stil animacije, pokrenuta animacija isti je uzrok.
    const poStilu = new Set(razlike.filter((r) => r.vrsta === "stil" && /^(::\S+ )?(animation|transition)-/.test(r.svojstvo)).map((r) => r.uzor.broj));
    for (const r of usporediPokrenute(a.zapis, b.zapis, this.par)) if (!poStilu.has(r.uzor?.broj) && !await this.#odMisa(r.zapisi)) razlike.push(r);
    const fokusPar = a.fokus?.broj ? this.par.get(a.fokus.broj)?.broj : null;
    const istiFokus = a.fokus === null || b.fokus === null ? a.fokus === b.fokus : a.fokus.broj === null || b.fokus.broj === null ? a.fokus.opis === b.fokus.opis : fokusPar === b.fokus.broj;
    if (!istiFokus) zapisi("fokus", "fokus", a.fokus?.opis ?? "nigdje", b.fokus?.opis ?? "nigdje", await this.cvor(this.A, a.fokus?.broj ?? null));
    for (const [vrsta, k, naziv] of [["označeno", "oznaceno", "označeni tekst"], ["pomak", "pomak", "pomak stranice x y"], ["adresa", "mjesto", "adresa"]]) if (a[k] !== b[k]) zapisi(vrsta, naziv, a[k] || "(ništa)", b[k] || "(ništa)", null);
    for (const [vrsta, k] of [["događaj", "dogadaji"], ["konzola", "konzola"]]) for (const [svojstvo, x, y] of visak(a[k], b[k])) zapisi(vrsta, svojstvo, x, y, null);
    // Bez promjene elemenata, stila i pomaka slika je ista kao u prošlom koraku; samo platno se mijenja mimo toga.
    if (razlike.length === 0 && (a.platno || b.platno || a.izvan.length + b.izvan.length > 0 || this.#zadnjaSlika !== `${a.zbroj} ${a.pomak}`)) { razlike = await this.#slike(); if (razlike.length === 0) this.#zadnjaSlika = `${a.zbroj} ${a.pomak}`; }
    // Radnja koja kod nas ne čini ništa (ili čini ono čega u uzoru nema) jedan je uzrok, a ne popis svega što nedostaje.
    if (radnja && razlike.length > 0 && this.promjena[0] !== this.promjena[1]) {
      const ostalo = razlike.filter((r) => r.vrsta === "konzola");
      razlike = [{ vrsta: "ponašanje", uzor: uzorov, nas: null, svojstvo: radnja, prije: this.promjena[0] ? "mijenja zaslon" : "ne mijenja ništa", poslije: neuspjeh ?? (this.promjena[1] ? "mijenja zaslon" : "ne mijenja ništa") }, ...ostalo];
    }
    return [...razlike, ...ostaci];
  }

  /** Prijelaz koji se pokrenuo samo na jednoj strani, jer se sadržaj pomaknuo ispod mirnog pokazivača. */
  async #odMisa([x, y]) {
    if ((x && y) || (x ?? y).vrsta !== "transition") return false;
    const [z, svoja, druga] = x ? [x, this.A, this.B] : [y, this.B, this.A];
    if (await svoja.odMisa({ ...z, broj: null })) return true;
    const broj = z.broj === null ? null : x ? this.par.get(z.broj)?.broj : this.#uzorov(z.broj);
    return broj ? druga.odMisa({ broj, ime: z.ime }) : false;
  }

  /** Broj elementa uzora za element našeg zaslona. */
  #uzorov(broj) { return this.par instanceof Map ? [...this.par].find(([, n]) => n.broj === broj)?.[0] : broj; }

  /** Elementi koje mijenja miš, s obje strane, pod brojem i opisom uzora. */
  async osjetljivi() {
    const b = await this.B.osjetljivi();
    const nase = new Map(b.popis.map((x) => [this.#uzorov(x.broj), x]).filter(([broj]) => broj));
    const a = await this.A.osjetljivi([...nase.keys()]);
    const redni = new Map();
    const popis = a.popis.filter((x) => this.par.get(x.broj)).map((x) => {
      const n = nase.get(x.broj);
      const skupina = [x.broj.split(":")[0], x.oblik, x.znak, n?.znak ?? ""].join("¦");
      redni.set(skupina, (redni.get(skupina) ?? 0) + 1);
      return { ...x, hover: x.hover || Boolean(n?.hover), active: x.active || Boolean(n?.active), skupina, kljuc: `${skupina}¦${redni.get(skupina)}` };
    });
    const manjka = [["uzora", a], ["našeg zaslona", b]].flatMap(([strana, x]) => [...x.necitljivi.map((l) => `:hover i :active ${strana}: stilski list ${l.split("/").pop()} nije čitljiv`), ...x.neispitivo.map((s) => `pravilo ${strana} „${s}”: ne zna se koji element treba dotaknuti mišem`)]);
    return { popis, manjka };
  }

  /** Elementi uzora na kojima vrijedi pokušati, kad na bilo kojoj strani radnju sluša netko izvan kontrola. */
  async pokusaji(kontrole) {
    const vrste = [...new Set((await Promise.all([this.A.slusaciIzvana(), this.B.slusaciIzvana()])).flat())];
    return vrste.length === 0 ? [] : (await this.A.pokusaji(kontrole.map((k) => k.broj), vrste)).filter((x) => this.par.get(x.broj));
  }

  /** Fokus mijenja i druge elemente (:focus-within, `:focus + .opis`), a Tab inače mjeri samo element u fokusu. */
  async #okoFokusa() {
    const [a, b] = await Promise.all([this.A.dirnuti(), this.B.dirnuti()]);
    const parovi = [...new Set([...a, ...b.map((x) => this.#uzorov(x)).filter(Boolean)])].map((x) => [x, this.par.get(x)?.broj]).filter(([, y]) => y);
    if (parovi.length === 0) return [];
    const [s, t] = await Promise.all([this.A.stilovi(parovi.map((x) => x[0])), this.B.stilovi(parovi.map((x) => x[1]))]);
    const puni = [];
    for (const [i, [x, y]] of parovi.entries()) { const r = samoRazlicito(s[i], t[i]); if (Object.keys(r.a).length + Object.keys(r.b).length > 0) puni.push({ uzor: await this.cvor(this.A, x), nas: await this.cvor(this.B, y), roditelj: -1, ...r }); }
    return uzrociStila(puni);
  }

  #zadnjaSlika = null;
  /** Slika hvata ono što elementi ne govore: sadržaj slika, platna i klizače. */
  async #slike() {
    const slikaj = () => Promise.all([this.A.slika(), this.B.slika()]);
    const [x, y] = (await slikaj()).map((s) => new Set([s]));
    // Kursor u polju treperi u stvarnom vremenu, pa se nejednake slike ponavljaju dok se ne pogodi isti trenutak.
    for (let i = 0; i < 8 && ![...x].some((s) => y.has(s)); i++) { await zastoj(170); const [m, n] = await slikaj(); x.add(m); y.add(n); }
    if ([...x].some((s) => y.has(s))) return [];
    return [{ vrsta: "slika", uzor: null, nas: null, svojstvo: "vidljivi dio", prije: "uzor", poslije: `isti elementi i stilovi, a drukčija slika${await razlikaSlika(this.preglednik, [...x].at(-1), [...y].at(-1))}` }];
  }

  /** Obilazi zaslon tipkom Tab dok se fokus ne vrati na početak. */
  async redoslijed(najvise) {
    const razlike = [];
    const vidjeni = new Set();
    let koraka = 0;
    await Promise.all([this.A.dirnuti(), this.B.dirnuti()]);
    for (; koraka < najvise; koraka++) {
      const [a, b] = await Promise.all([this.A.tab(), this.B.tab()]);
      this.zbroj.koraka++;
      const isti = a.broj !== null && b.broj !== null ? this.par.get(a.broj)?.broj === b.broj : a.broj === b.broj && a.opis === b.opis;
      const cvor = await (isti ? null : this.cvor(this.A, a.broj));
      if (!isti) { razlike.push({ vrsta: "fokus", uzor: cvor, nas: null, svojstvo: `Tab, ${koraka + 1}. put`, prije: a.opis, poslije: b.opis }); break; }
      if (a.stil) { const r = samoRazlicito(a.stil, b.stil); if (Object.keys(r.a).length + Object.keys(r.b).length > 0) razlike.push(...uzrociStila([{ uzor: await this.cvor(this.A, a.broj), nas: await this.cvor(this.B, b.broj), roditelj: -1, ...r }])); }
      razlike.push(...await this.#okoFokusa());
      if (vidjeni.has(a.broj ?? a.opis)) break;
      vidjeni.add(a.broj ?? a.opis);
    }
    return { razlike, koraka, prekinuto: koraka >= najvise };
  }
}

function samoRazlicito(x, y) {
  // Od elementa kojeg nema na zaslonu poznat je samo `display`, pa se samo on i uspoređuje.
  if (Object.keys(x).length === 1 || Object.keys(y).length === 1) [x, y] = [{ display: x.display }, { display: y.display }];
  const razl = [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]);
  const uzmi = (z) => Object.fromEntries(razl.filter((k) => k in z).map((k) => [k, z[k]]));
  return { a: uzmi(x), b: uzmi(y) };
}

/** Poruke koje ima samo jedna strana. */
function visak(a, b) {
  const y = [...b];
  const samoA = a.filter((t) => { const i = y.indexOf(t); if (i >= 0) y.splice(i, 1); return i < 0; });
  return [...samoA.map((t) => ["samo na uzoru", t, "(nema)"]), ...y.map((t) => ["samo kod nas", "(nema)", t])];
}

async function razlikaSlika(preglednik, a, b) {
  const s = await preglednik.newPage();
  try {
    return await s.evaluate(async (slike) => {
      const podaci = await Promise.all(slike.map(async (x) => { const i = new Image(); i.src = `data:image/png;base64,${x}`; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height); }));
      const [p, q] = podaci;
      if (p.width !== q.width || p.height !== q.height) return ` (${p.width}×${p.height} i ${q.width}×${q.height})`;
      let [x0, y0, x1, y1, n] = [p.width, p.height, 0, 0, 0];
      for (let i = 0; i < p.data.length; i += 4) if (p.data[i] !== q.data[i] || p.data[i + 1] !== q.data[i + 1] || p.data[i + 2] !== q.data[i + 2]) { const [x, y] = [(i / 4) % p.width, Math.floor(i / 4 / p.width)]; n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return `, ${n} px od ${x0},${y0} do ${x1},${y1}`;
    }, [a, b]);
  } finally { await s.close(); }
}
