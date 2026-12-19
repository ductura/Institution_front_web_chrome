// LEKTA-PRAVOPIS-DOPUNE: nase dopune hr-dicta (dict/hr-dopune.ts). Rjecnik ostaje nepromijenjen i bez
// dopuna daje iste presude kao prije (pravopis.test.ts); dopune samo dodaju rijeci, svaka ima model i izvor.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dodajDopune, HR_DOPUNE, procitajDopune } from "../dict/dopune.ts";
import { createSpellEngine, type Speller } from "../dict/spell/engine.ts";

const DICT = join(import.meta.dirname, "..", "dict");
const AFF = readFileSync(join(DICT, "hr_HR.aff"));
const DIC = readFileSync(join(DICT, "hr_HR.dic"));
const DIC_TEKST = DIC.toString("utf8");
const samoRjecnik = createSpellEngine(AFF, DIC);
const sDopunama = (): Speller => {
  const s = createSpellEngine(AFF, DIC);
  expect(dodajDopune(s).odbijeno).toEqual([]);
  return s;
};
const UNOSI = procitajDopune(HR_DOPUNE);
const korijen = (u: string) => u.split("/")[0]!;

const IZVORI = readFileSync(join(DICT, "hr-dopune-izvori.tsv"), "utf8")
  .replace(/\r/g, "")
  .split("\n")
  .filter((r) => r.trim())
  .slice(1)
  .map((r) => r.split("\t"));

/** Broj zastavica (AF) korijena u hr_HR.dic, tocno kako je zapisan. */
const zastaviceModela = (model: string) => DIC_TEKST.match(new RegExp(`^${model}/(\\d+)$`, "mu"))?.[1];

describe("struktura datoteke dopuna", () => {
  it("svaki unos je NFC, jedna rijec, s brojem zastavica, bez duplikata, abecedno", () => {
    expect(UNOSI.length).toBeGreaterThanOrEqual(14);
    for (const u of UNOSI) {
      expect(u, u).toBe(u.normalize("NFC"));
      expect(u, u).toMatch(/^[\p{L}-]+\/\d+$/u);
    }
    expect(new Set(UNOSI.map((u) => korijen(u).toLowerCase())).size).toBe(UNOSI.length);
    expect([...UNOSI].sort((a, b) => a.localeCompare(b, "hr"))).toEqual(UNOSI);
    expect(HR_DOPUNE.split("\n").filter((r) => r.trim() && !r.trim().startsWith("#")).length).toBe(UNOSI.length);
  });

  it("svaka zastavica postoji i ima pravilo nastavka: provjera ne odbija nijedan unos", () => {
    expect(dodajDopune(createSpellEngine(AFF, DIC)).odbijeno).toEqual([]);
  });

  it("svaki unos ima model iz hr-dicta s istim zastavicama i izvor s poveznicom, i obrnuto", () => {
    expect(IZVORI.map((r) => r[0])).toEqual(UNOSI.map(korijen));
    for (const [rijec, model, izvor, url] of IZVORI) {
      const unos = UNOSI.find((u) => korijen(u) === rijec)!;
      expect(zastaviceModela(model!), `${rijec}: model ${model}`).toBe(unos.split("/")[1]);
      expect(izvor?.trim(), rijec).toBeTruthy();
      expect(url, rijec).toMatch(/^https:\/\/\S+$/u);
    }
  });
});

describe("dopune ne mijenjaju presude rjecnika", () => {
  it("hr-dict sam ne zna nijednu dopunu: svaka je stvarno nova rijec", () => {
    for (const u of UNOSI) expect(samoRjecnik.spell(korijen(u)), korijen(u)).toBe(false);
  });

  it("nijedna dopuna nije krivo napisana inacica rijeci iz hr-dicta (c/č/ć, s/š, z/ž, d/đ, dž/đ, ije/je)", () => {
    const zamjene: [RegExp, string[]][] = [
      [/[cčć]/gu, ["c", "č", "ć"]], [/[sš]/gu, ["s", "š"]], [/[zž]/gu, ["z", "ž"]], [/[dđ]/gu, ["d", "đ"]],
    ];
    const inacice = (w: string) => {
      const out = new Set<string>();
      for (const [re, slova] of zamjene) {
        for (const m of w.matchAll(re)) for (const s of slova) out.add(w.slice(0, m.index) + s + w.slice(m.index! + 1));
      }
      for (const [a, b] of [["dž", "đ"], ["đ", "dž"], ["ije", "je"], ["je", "ije"]] as const) {
        for (let i = w.indexOf(a); i >= 0; i = w.indexOf(a, i + 1)) out.add(w.slice(0, i) + b + w.slice(i + a.length));
      }
      out.delete(w);
      return out;
    };
    for (const u of UNOSI) {
      for (const v of inacice(korijen(u))) expect(samoRjecnik.spell(v), `${korijen(u)} ~ ${v}`).toBe(false);
    }
  });

  it("s dopunama sve presude orakla za ispravno ostaju ispravne, a novo prihvacene rijeci dolaze samo iz dopuna", () => {
    const s = sDopunama();
    const oblici = new Set<string>();
    for (const u of UNOSI) {
      const zast = s.aff.parseFlags(u.split("/")[1]!);
      for (const o of s.expand(korijen(u), zast)) oblici.add(o.toLowerCase());
    }
    const redovi = readFileSync(join(import.meta.dirname, "pravopis", "hunspell-verdicts.tsv"), "utf8")
      .split("\n")
      .filter((r) => r && !r.startsWith("#"))
      .map((r) => r.split("\t"));
    expect(redovi.length).toBeGreaterThan(20_000);
    for (const [rijec, presuda] of redovi) {
      if (presuda === "1") expect(s.spell(rijec!), rijec).toBe(true);
      else if (s.spell(rijec!)) expect(oblici, `${rijec} prihvacen bez dopune`).toContain(rijec!.toLowerCase().replace(/[.,]+$/u, ""));
    }
  });

  it("s dopunama prvi prijedlog Hunspella ostaje medju nasih prvih 5 kao bez njih (pravopis.test.ts)", () => {
    const s = sDopunama();
    const redovi = readFileSync(join(import.meta.dirname, "pravopis", "hunspell-suggestions.tsv"), "utf8")
      .split("\n")
      .filter((l) => l && !l.startsWith("# "))
      .map((l) => l.split("\t") as [string, string]);
    expect(redovi.length).toBe(200);
    const promasaj = (sp: Speller) => redovi.filter(([t, prvi]) => !sp.suggest(t).slice(0, 5).includes(prvi)).map(([t]) => t);
    expect(promasaj(s)).toEqual(promasaj(samoRjecnik));
  }, 240_000);

  it("dopuna ne moze promijeniti rjecnik: postojeca rijec, nepoznata ili kontrolna zastavica i ne-NFC se odbijaju", () => {
    const s = createSpellEngine(AFF, DIC);
    expect(s.addRoot("kuća/360")).toBe("riječ već postoji");
    expect(s.addRoot("Kuća")).toBe("riječ već postoji");
    expect(s.addRoot("kuće/360")).toBe("rječnik već prihvaća riječ"); // oblik, ne korijen
    expect(s.addRoot("Kuće")).toBe("rječnik već prihvaća riječ");
    expect(s.addRoot("validacijom")).toBeNull(); // nepoznata rijec bez zastavica smije
    expect(s.addRoot("dvije riječi")).toBe("nije jedna riječ");
    expect(s.addRoot("validacija/9999")).toBe("neispravne zastavice");
    expect(s.addRoot("validacija/1")).toMatch(/^zastavica ZZ nema pravilo nastavka$/u); // AF 1 = NEEDAFFIX
    expect(s.addRoot("validacija/ZN")).toBe("zastavica ZN nema pravilo nastavka"); // FORBIDDENWORD se ne moze podmetnuti
    expect(s.addRoot("validacija\u0301")).toBe("nije NFC");
    expect(s.spell("kuća")).toBe(true);
    expect(s.spell("kuće")).toBe(true);
    expect(s.addRoot("validacija/365")).toBeNull();
    expect(s.addRoot("validacija/365")).toBe("riječ već postoji");
  });
});

describe("dopune se sklanjaju i sprezu kao njihov model", () => {
  // Rucno zapisani oblici (ne iz expand), da krivi model padne na testu.
  const OBLICI: Record<string, { da: string[]; ne: string[] }> = {
    anonimizacija: { da: ["anonimizacije", "anonimizaciju", "anonimizacijom", "anonimizacijama"], ne: ["anonimizacijeh", "anonimizacijaa"] },
    hermeneutički: { da: ["hermeneutička", "hermeneutičkog", "hermeneutičkim", "hermeneutičkoj"], ne: ["hermeneutičkiju", "hermeneutičan"] },
    interkvartilni: { da: ["interkvartilnog", "interkvartilna", "interkvartilnom", "interkvartilnih"], ne: ["interkvartilnoo", "interkvartilan"] },
    kurikul: { da: ["kurikula", "kurikulu", "kurikulom", "kurikuli", "kurikulima"], ne: ["kurikulov", "kurikulah"] },
    kvartil: { da: ["kvartila", "kvartilu", "kvartilom", "kvartili", "kvartilima"], ne: ["kvartilov", "kvartilah"] },
    metapodatak: { da: ["metapodatka", "metapodatku", "metapodaci", "metapodataka", "metapodacima", "metapodatke"], ne: ["metapodatakom", "metapodatkovi"] },
    preddiplomski: { da: ["preddiplomskog", "preddiplomska", "preddiplomskom", "preddiplomskih"], ne: ["preddiplomskiju", "preddiplomskoo"] },
    prijediplomski: { da: ["prijediplomskog", "prijediplomska", "prijediplomskom", "prijediplomskih"], ne: ["prijediplomskiju", "prijediplomskoo"] },
    prvostupnica: { da: ["prvostupnice", "prvostupnici", "prvostupnicu", "prvostupnicom", "prvostupnicama"], ne: ["prvostupnicaa", "prvostupnicah"] },
    prvostupnik: { da: ["prvostupnika", "prvostupniku", "prvostupnikom", "prvostupnici", "prvostupnicima"], ne: ["prvostupnikah", "prvostupniki"] },
    reakreditacija: { da: ["reakreditacije", "reakreditaciji", "reakreditaciju", "reakreditacijom"], ne: ["reakreditacijeh", "reakreditacijaa"] },
    validacija: { da: ["validacije", "validaciji", "validaciju", "validacijom", "validacijama"], ne: ["validacijeh", "validacijaa"] },
    validnost: { da: ["validnosti", "validnošću", "validnostima"], ne: ["validnosta", "validnostom"] },
    varijanca: { da: ["varijance", "varijanci", "varijancu", "varijancom", "varijancama"], ne: ["varijancah", "varijancaa"] },
  };

  it("svaki oblik koji pravila izvode iz dopune prolazi s dopunama", () => {
    const s = sDopunama();
    let n = 0;
    for (const u of UNOSI) {
      for (const o of s.expand(korijen(u), s.aff.parseFlags(u.split("/")[1]!))) {
        expect(s.spell(o), `${korijen(u)} -> ${o}`).toBe(true);
        n++;
      }
    }
    expect(n).toBeGreaterThan(UNOSI.length * 3);
  });

  it("svaka dopuna ima rucno zapisane oblike", () => {
    expect(Object.keys(OBLICI).sort()).toEqual(UNOSI.map(korijen).sort());
  });

  it("ocekivani oblici prolaze s dopunama, a ne prolaze bez njih; krivi oblici ne prolaze ni s dopunama", () => {
    const s = sDopunama();
    for (const [rijec, { da, ne }] of Object.entries(OBLICI)) {
      for (const w of [rijec, ...da]) {
        expect(s.spell(w), w).toBe(true);
        expect(samoRjecnik.spell(w), `${w} bez dopuna`).toBe(false);
      }
      expect(s.spell(rijec[0]!.toUpperCase() + rijec.slice(1)), `${rijec} na pocetku recenice`).toBe(true);
      for (const w of ne) expect(s.spell(w), w).toBe(false);
    }
  });

  it("prijedlozi za krivo napisanu dopunu nude dopunu", () => {
    const s = sDopunama();
    expect(s.suggest("validacjia")).toContain("validacija");
    expect(s.suggest("prijediplomsk")).toContain("prijediplomski");
  });
});
