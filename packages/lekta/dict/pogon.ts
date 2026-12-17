/**
 * Pravopisni pogon za Lektine provjere (audits): provjera pravopisa u cistom JS-u (dict/spell,
 * LEKTA-PRAVOPIS-JS) + hrvatski rjecnik hr-dict. Bez WebAssemblyja i bez hunspell-asm.
 *
 * Rjecnik (hr_HR.aff, hr_HR.dic) je NEPROMIJENJEN i ucitava se kao zasebna datoteka podataka;
 * vlastite dopune su u hr-dopune.txt i ulaze u provjeru tek u memoriji, nakon ucitavanja rjecnika.
 * Sve je lokalno: ni rjecnik ni tekst rada ne napustaju preglednik. Domacin daje samo `citaj`, pa nema
 * novog mreznog ni izravnog uvoza. Rjecnik: LGPL/SISSL, Denis Lackovic 2003, vidi DICTIONARY-LICENSE.txt.
 *
 * Lektin spellcheck-runner (src/, pribijen uz PRILAGODBE.patch) ocekuje modul oblika hunspell-asm
 * (`loadModule` -> `mountBuffer` + `create`). Ovaj pogon daje taj oblik nad JS provjerom, pa Lektin kod
 * ostaje kakav jest.
 */
import type { PravopisniPogon } from "../src/integration/ductura-adapteri.ts";
import { createSpellEngine, type SpellEngine } from "./spell/engine.ts";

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
  /** Bajtovi jedne datoteke uz ovaj modul (aff, dic ili dopune), npr. iz buildove staticne datoteke. */
  citaj: (datoteka: string) => Promise<Uint8Array>;
}

/** Modul u obliku koji Lektin spellcheck-runner ocekuje, nad JS provjerom; dopune ulaze preko addWord. */
export function jsProvjeraModul(dopune: readonly string[] = []) {
  const datoteke = new Map<string, Uint8Array>();
  return {
    mountBuffer: (bajtovi: Uint8Array, ime: string) => {
      const putanja = `/${ime}`;
      datoteke.set(putanja, bajtovi);
      return putanja;
    },
    create: (affPutanja: string, dicPutanja: string): SpellEngine => {
      const aff = datoteke.get(affPutanja);
      const dic = datoteke.get(dicPutanja);
      if (!aff || !dic) throw new Error("Datoteka rjecnika nije ucitana.");
      const provjera = createSpellEngine(aff, dic);
      for (const r of dopune) provjera.addWord(r);
      return provjera;
    },
  };
}

/**
 * Pogon za `postaviDucturaAdaptere({ poziv, pravopis })`. Rjecnik se cita nepromijenjen; dopune se
 * dodaju u svaku stvorenu provjeru preko addWord (nista se ne zapisuje u datoteke rjecnika).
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
      const rijeci = await dopuneJednom();
      return { loadModule: async () => jsProvjeraModul(rijeci) };
    },
    aff: () => opcije.citaj(HR_DICT_DATOTEKE.aff),
    dic: () => opcije.citaj(HR_DICT_DATOTEKE.dic),
  };
}
