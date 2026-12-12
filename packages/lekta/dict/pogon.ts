/**
 * Pravopisni pogon za Lektine provjere (audits): Hunspell + hrvatski rjecnik hr-dict.
 *
 * Rjecnik (hr_HR.aff, hr_HR.dic) je NEPROMIJENJEN i ucitava se kao zasebna datoteka podataka;
 * vlastite dopune su u hr-dopune.txt i ulaze u Hunspell tek u memoriji, nakon ucitavanja rjecnika.
 * Sve je lokalno: ni rjecnik ni tekst rada ne napustaju preglednik. Ovaj modul ne uvozi nista izvana
 * (ni hunspell-asm ni mrezu): domacin daje `ucitajHunspell` i `citaj`, pa nema novog mreznog ni
 * izravnog uvoza. Rjecnik: LGPL/SISSL, Denis Lackovic 2003, vidi DICTIONARY-LICENSE.txt.
 */
import type { PravopisniPogon } from "../src/integration/ductura-adapteri.ts";

/** Datoteke rjecnika uz ovaj modul (relativno prema `import.meta.url`). */
export const HR_DICT_DATOTEKE = {
  aff: "./hr_HR.aff",
  dic: "./hr_HR.dic",
  dopune: "./hr-dopune.txt",
} as const;

/** Dopune iz teksta: jedna rijec po retku; prazni retci i retci s # se preskacu. */
export function procitajDopune(tekst: string): string[] {
  const rijeci = new Set<string>();
  for (const redak of tekst.replace(/\r/g, "").split("\n")) {
    const r = redak.trim();
    if (r && !r.startsWith("#")) rijeci.add(r);
  }
  return [...rijeci];
}

export interface HrDictOpcije {
  /** Dinamicki uvoz hunspell-asm (daje domacin; modul s `loadModule`). */
  ucitajHunspell: PravopisniPogon["ucitajHunspell"];
  /** Bajtovi jedne datoteke uz ovaj modul (aff, dic ili dopune), npr. iz buildove staticne datoteke. */
  citaj: (datoteka: string) => Promise<Uint8Array>;
}

/**
 * Pogon za `postaviDucturaAdaptere({ poziv, pravopis })`. Rjecnik se cita nepromijenjen; dopune se
 * dodaju u svaki stvoreni Hunspell preko addWord (nista se ne zapisuje u datoteke rjecnika).
 */
export function stvoriHrDictPogon(opcije: HrDictOpcije): PravopisniPogon {
  let dopune: Promise<string[]> | null = null;
  const dopuneJednom = () =>
    (dopune ??= opcije.citaj(HR_DICT_DATOTEKE.dopune).then(
      (b) => procitajDopune(new TextDecoder("utf-8").decode(b)),
      (greska) => {
        dopune = null; // propali citanje se ne pamti: sljedeci pokusaj cita datoteku ponovno
        throw greska;
      },
    ));
  return {
    ucitajHunspell: async () => {
      const modul = await opcije.ucitajHunspell();
      const rijeci = await dopuneJednom();
      return {
        loadModule: async () => {
          const tvornica = await modul.loadModule();
          return {
            mountBuffer: (b: Uint8Array, ime: string) => tvornica.mountBuffer(b, ime),
            create: (affPutanja: string, dicPutanja: string) => {
              const hunspell = tvornica.create(affPutanja, dicPutanja);
              for (const r of rijeci) hunspell.addWord(r);
              return hunspell;
            },
          };
        },
      };
    },
    aff: () => opcije.citaj(HR_DICT_DATOTEKE.aff),
    dic: () => opcije.citaj(HR_DICT_DATOTEKE.dic),
  };
}
