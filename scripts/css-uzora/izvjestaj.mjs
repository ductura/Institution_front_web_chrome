// Što se ispisuje i sprema: dokaz vezan uz verziju, završni redak i mapa sa slikama. Repozitoriji su javni,
// pa ispis ne smije sadržavati putanje računala, upite iz adresa ni druge podatke za prijavu.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";

import { REPO } from "./strana.mjs";

export const sha = (x) => createHash("sha256").update(x).digest("hex");

const git = (mapa, ...naredba) => { try { return execFileSync("git", ["-C", mapa, ...naredba], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; } };

/**
 * Svaka apsolutna putanja, na bilo kojem računalu: `/mapa/…`, `C:\…` i `\\poslužitelj\…`. Ime mape smije imati razmake ako iza
 * njega slijedi još jedna kosa crta, a ime datoteke ako završava nastavkom.
 */
const DIO = String.raw`[^\s\\/"„”<>|]+`;
const PUTANJA = new RegExp(String.raw`(?<![\w.~%/\\…])(?:[A-Za-z]:[\\/]+|\\\\|/(?=${DIO}(?: ${DIO}){0,4}/))(?:${DIO}(?: ${DIO}){0,4}[\\/]+)*(?:[^\s\\/"„”<>|():,;]+(?:(?: [^\s\\/"„”<>|():,;]+){0,4}\.[A-Za-z][A-Za-z0-9]{0,5}(?![\w]))?)?`, "g");
/** Osobna mapa sama za sebe: zadnji dio putanje ime je korisnika. */
const KORISNIK = /^(?:\/(?:home|Users)|[A-Za-z]:[\\/]+Users)[\\/]+[^\\/]+[\\/]*$/i;

/** Skriva putanje i upite iz mrežnih adresa. */
export function ocisti(t) {
  const osnova = String(t).replace(/file:\/\/(?:localhost)?(?=\/)/gi, "").replace(/(https?:\/\/)(?:[^\s/@"”]+@)?([^\s?#"”)]+)[?#][^\s"”)]*/g, "$1$2").replace(/(https?:\/\/)[^\s/@"”]+@/g, "$1");
  return [REPO, homedir(), tmpdir(), process.cwd()].map((m) => resolve(m)).filter((m) => m.length > 3).sort((a, b) => b.length - a.length)
    .flatMap((m) => [m, m.replaceAll("\\", "/")]).reduce((s, m) => s.replaceAll(m, "…"), osnova)
    .replace(PUTANJA, (p) => { const d = p.split(/[\\/]+/).filter(Boolean); return KORISNIK.test(p) || d.length < 2 ? "…" : `…/${d.at(-1)}`; });
}

const uRepou = (p) => { const r = relative(REPO, resolve(p)); return r.startsWith("..") || isAbsolute(r) ? `${basename(p)} (izvan repoa)` : r.replaceAll("\\", "/"); };

/** Repo i commit mape. Bez remotea piše samo da se ne zna, umjesto da se pogađa. */
export function verzija(mapa) {
  const head = git(mapa, "rev-parse", "HEAD");
  if (!head) return null;
  const izmjena = (git(mapa, "status", "--porcelain") ?? "").split("\n").filter(Boolean).length;
  const repo = /([\w.-]+\/[\w.-]+?)(?:\.git)?$/.exec(git(mapa, "remote", "get-url", "origin") ?? "")?.[1] ?? "repo bez remotea";
  return { repo, head, izmjena, redak: `${repo}@${head}, ${izmjena === 0 ? "bez nespremljenih izmjena" : `NESPREMLJENIH IZMJENA: ${izmjena}`}` };
}

/** Opisuje jednu stranu: lokalnu datoteku po commitu i zbroju posluženih datoteka, a mrežnu po onome što se da provjeriti. */
export async function porijeklo(strana, otisak) {
  if (/^https?:/.test(strana.adresa)) {
    const nasa = verzija(REPO);
    if (strana.pokrenuto) return `${ocisti(strana.adresa)}, gotova izgradnja (next build + next start), ${strana.pokrenuto.izgradeno ? `izgrađena za ovu usporedbu iz ${strana.pokrenuto.stablo?.redak ?? "commita koji nije poznat"}` : "od ranije, verzija NIJE POTVRĐENA"}`;
    if (strana.verzija) {
      try {
        const t = await (await fetch(strana.verzija, { signal: AbortSignal.timeout(10_000) })).text();
        const nadjeno = /\b[0-9a-f]{40}\b/.exec(t)?.[0];
        if (nadjeno) return `${ocisti(strana.adresa)}, poslužitelj javlja verziju ${nadjeno}${nadjeno === nasa?.head ? ", ista kao naš repo" : ", RAZLIČITA od našeg repoa"}`;
      } catch { /* niže: nije potvrđena */ }
    }
    return `${ocisti(strana.adresa)}, verzija poslužene aplikacije NIJE POTVRĐENA (commit repoa ne dokazuje da je baš on pokrenut)`;
  }
  const datoteka = strana.adresa.split(/[?#]/)[0];
  const puna = isAbsolute(datoteka) ? datoteka : join(REPO, datoteka);
  const { repo, commit, putanja } = strana.izvor ?? {};
  const v = verzija(dirname(puna));
  const korijen = v && git(dirname(puna), "rev-parse", "--show-toplevel");
  const pracena = v && git(dirname(puna), "ls-files", "--error-unmatch", puna) !== null;
  const izvor = pracena ? `${v.redak}, ${relative(korijen, puna).replaceAll("\\", "/")}` : commit ? `${repo}@${commit}, ${putanja ?? basename(puna)} (prema opisu, nije provjereno)` : `${uRepou(puna)}, commit nije poznat (datoteka nije u gitu; dodaj polje „izvor”)`;
  return `${izvor}; sha256 posluženih datoteka ${otisak}`;
}

/** Istraživanje (miš iznad kontrola i elemenata s pravilom :hover ili :active) ne prolazi sve kombinacije širine i teme. */
const samoNekeKombinacije = (r) => r.misNa?.length > 0 && r.misNa.length < r.kombinacija;

/** Završni redak: riječ „jednako” smije stajati samo kad je sve doista izmjereno. */
export function zakljucak(r) {
  const probni = r.probnih === null ? ", provjera probnih podataka isključena" : r.probnih === undefined ? "" : `, probnih podataka na popisu: ${r.probnih}`;
  const prihvaceno = r.prihvaceno?.broj > 0 ? `, prihvaćenih razlika: ${r.prihvaceno.broj} (odstupanja: ${r.prihvaceno.popis.length})` : "";
  const mis = samoNekeKombinacije(r) ? `, miš iznad kontrola i ostalih elemenata ispitan samo na ${r.misNa.join(" i ")}` : "";
  const mjereno = `${r.kombinacija} kombinacija, ${r.mjerenja} mjerenja, ${r.koraka} koraka, ${r.parova} parova elemenata${probni}${prihvaceno}${mis}`;
  if (r.broj > 0) return { izlaz: 1, tekst: `usporedba: ${r.broj} razlika${r.nedosegnuto.length > 0 ? `, a ${r.nedosegnuto.length} stvari nije izmjereno` : ""} (${mjereno})` };
  // Nula, null i NaN znače da mjerenja nije bilo; prazna stranica jednaka je svakoj praznoj stranici.
  const prazno = Object.entries({ kombinacija: r.kombinacija, mjerenja: r.mjerenja, koraka: r.koraka, "parova elemenata": r.parova, "ispitanih kontrola": r.pokrivenost.ispitano }).filter(([, v]) => !(v > 0)).map(([k]) => k);
  if (r.pokrivenost.istrazeno && r.nedosegnuto.length === 0 && prazno.length > 0) return { izlaz: 3, tekst: `usporedba: NIJE POTPUNA, neprovjereno. Nula: ${prazno.join(", ")} (${mjereno})` };
  if (!Number.isInteger(r.broj)) return { izlaz: 3, tekst: `usporedba: NIJE POTPUNA, neprovjereno. Broj razlika nije poznat (${mjereno})` };
  if (r.nedosegnuto.length > 0) return { izlaz: 3, tekst: `usporedba: NIJE POTPUNA. U izmjerenom nema razlika, ali ${r.nedosegnuto.length} stvari nije izmjereno (${mjereno})` };
  if (!r.pokrivenost.istrazeno) return { izlaz: 3, tekst: `usporedba: NIJE POTPUNA. U zadanim stanjima nema razlika, ali kontrole nisu istražene (${mjereno})` };
  return { izlaz: 0, tekst: `usporedba: jednako u svemu što je izmjereno${r.prihvaceno?.broj > 0 ? " osim prihvaćenih odstupanja" : ""}, 0 razlika (${mjereno})` };
}

/** Cijeli ispis jedne usporedbe. Bez `sve` dugi popisi su skraćeni. */
export function ispis(r, { sve = false } = {}) {
  const redci = [];
  const dodaj = (popis, najvise, uvod = "") => { for (const x of popis.slice(0, sve ? undefined : najvise)) redci.push(`${uvod}${x}`); if (!sve && popis.length > najvise) redci.push(`… i još ${popis.length - najvise}; sve s --sve`); };
  dodaj(r.redci, 80);
  for (const x of r.neiskoristeno) redci.push(`odstupanje se više ne pojavljuje: ${JSON.stringify(x)}`);
  dodaj(r.nedosegnuto, 25, "nije izmjereno: ");
  const p = r.pokrivenost;
  if (p.istrazeno) {
    redci.push(`pokrivenost: ${p.ispitano} kontrola, ${p.stanja} stanja (${p.ponovljena} i na ostalim širinama i temama), tipka Tab ${p.tabova} puta, ostale tipke: ${p.tipke.join(" ")}; samo klikom ispitano ${p.samoKlik} kontrola iz dugih popisa, izuzeto ${p.izuzeto.length}; miš iznad ${p.prelazaka} elemenata koji nisu kontrole${p.prelaziUzorkom > 0 ? ` (još ${p.prelaziUzorkom} istog oblika i s istim pravilima nije zasebno)` : ""}${p.pokusano > 0 ? `; klik pokušan na ${p.pokusano} oblika elemenata koji nisu kontrole, reagira ${p.reagiralo}` : ""}`);
    if (p.nemaIh.length > 0) redci.push(`  stanja kojih na toj širini na uzoru nema: ${p.nemaIh.join(", ")}`);
    if (p.drugiPodatak.length > 0) redci.push(`  ispitano s jednim podatkom, a s drugim ostalo skriveno: ${p.drugiPodatak.length} (${p.drugiPodatak.slice(0, sve ? undefined : 3).join(", ")}${!sve && p.drugiPodatak.length > 3 ? " …" : ""})`);
    for (const x of p.izuzeto) redci.push(`  izuzeto: ${x}`);
    const redom = p.skripte.filter((x) => x.izvedeno > 0);
    const nisu = (x) => (x.neizvedene.length === 0 ? "" : ` (nisu: ${x.neizvedene.toSorted().slice(0, sve ? undefined : 8).join(", ")}${!sve && x.neizvedene.length > 8 ? " …" : ""})`);
    if (redom.length > 0) redci.push(`izvedene funkcije uzora: ${redom.map((x) => `${x.skripta} ${x.izvedeno}/${x.izvedeno + x.neizvedene.length}${nisu(x)}`).join("; ")}`);
    if (p.skripte.length > redom.length) redci.push(`skripte uzora iz kojih se ništa nije izvelo: ${p.skripte.length - redom.length}${sve ? ` (${p.skripte.filter((x) => x.izvedeno === 0).map((x) => x.skripta).join(", ")})` : ""}`);
  }
  // Što je unaprijed prihvaćeno ili izuzeto mora biti u dokazu, i kad ne utječe na ishod.
  const izuzeto = [...(r.prihvaceno?.popis ?? []).map((x) => `prihvaćeno odstupanje ${x.selektor}, ${x.svojstvo}: razlika ${x.broj}, razlog: ${x.razlog.trim()}`), ...(r.izuzeca ?? []).map((x) => `izuzeto prema opisu: ${x}`), ...Object.entries(r.nazivi ?? {}).map(([a, b]) => `ime „${a}” kod nas vrijedi kao „${b}” na uzoru`)];
  if (!r.dokaz) redci.push(...izuzeto);
  const { izlaz, tekst } = zakljucak(r);
  if (r.dokaz) {
    const d = r.dokaz;
    redci.push("--- dokaz ---", `naš repo: ${d.repo}`, `uzor: ${d.uzor}`, `naš zaslon: ${d.nas}`, `opis: ${d.opis}`, `preglednik: ${d.preglednik}${d.nemjereno.length > 0 ? `; u njemu nije mjereno: ${d.nemjereno.join(", ")}` : ""}`,
      `opseg: širine ${r.sirine.join(", ")}; teme ${r.teme.join(", ")}; uz smanjeno kretanje na ${r.sirine[0]}; ${r.koraka} koraka, ${p.ispitano} kontrola, ${p.stanja} stanja; korijeni ${r.korijeni.map((k) => k.join(" = ")).join(", ")}`,
      ...izuzeto,
      `nije izmjereno: ${r.nedosegnuto.length === 0 ? "ništa od zadanog opsega" : `${r.nedosegnuto.length} stvari`}${samoNekeKombinacije(r) ? `; osim toga miš iznad kontrola i elemenata s pravilom :hover ili :active nije ispitan na ${r.kombinacija - r.misNa.length} od ${r.kombinacija} kombinacija (samo na ${r.misNa.join(" i ")})` : ""}; razlika: ${r.broj}; prihvaćenih razlika: ${r.prihvaceno.broj}; izlaz: ${izlaz}; trajanje: ${d.trajanje} s`, "--- kraj dokaza ---");
  }
  redci.push(tekst);
  return { izlaz, redci: redci.map(ocisti) };
}

/** Mapa sa slikama „uzor, naše, razlika” za prvo pojavljivanje svakog uzroka. */
export class Mapa {
  static najvise = 40;
  #slike = [];
  #puna = 0;
  constructor(mapa, preglednik) { this.mapa = mapa; this.preglednik = preglednik; mkdirSync(mapa, { recursive: true }); }

  async dodaj(par, gdje) {
    if (this.#slike.length >= Mapa.najvise) { this.#puna++; return; }
    const ime = `${String(this.#slike.length + 1).padStart(2, "0")}.png`;
    this.#slike.push({ ime, gdje });
    const [a, b] = await Promise.all([par.A.slika(), par.B.slika()]);
    writeFileSync(join(this.mapa, ime), Buffer.from(await usporedno(this.preglednik, a, b), "base64"));
  }

  zavrsi(redci) {
    const popis = this.#slike.map((s) => `${s.ime}  ${ocisti(s.gdje)}`);
    if (this.#puna > 0) popis.push(`… još ${this.#puna} mjesta bez slike (granica ${Mapa.najvise})`);
    writeFileSync(join(this.mapa, "izvjestaj.txt"), `${redci.join("\n")}\n\nSlike (uzor, naše, razlika):\n${popis.join("\n") || "nema"}\n`);
  }
}

/** Jedna slika s tri polja; u trećem je crveno sve što se razlikuje. */
async function usporedno(preglednik, a, b) {
  const s = await preglednik.newPage();
  try {
    return await s.evaluate(async (slike) => {
      const [x, y] = await Promise.all(slike.map(async (t) => { const i = new Image(); i.src = `data:image/png;base64,${t}`; await i.decode(); return i; }));
      const [w, h] = [Math.max(x.width, y.width), Math.max(x.height, y.height)];
      const p = document.createElement("canvas");
      [p.width, p.height] = [w * 3 + 40, h];
      const c = p.getContext("2d", { willReadFrequently: true });
      c.fillStyle = "#777"; c.fillRect(0, 0, p.width, h);
      c.drawImage(x, 0, 0); c.drawImage(y, w + 20, 0);
      const [m, n] = [c.getImageData(0, 0, w, h), c.getImageData(w + 20, 0, w, h)];
      for (let i = 0; i < m.data.length; i += 4) {
        const isto = m.data[i] === n.data[i] && m.data[i + 1] === n.data[i + 1] && m.data[i + 2] === n.data[i + 2];
        const siva = 200 + (m.data[i] + m.data[i + 1] + m.data[i + 2]) / 14;
        m.data.set(isto ? [siva, siva, siva, 255] : [220, 0, 0, 255], i);
      }
      c.putImageData(m, 2 * (w + 20), 0);
      return p.toDataURL("image/png").split(",")[1];
    }, [a, b]);
  } finally { await s.close(); }
}
