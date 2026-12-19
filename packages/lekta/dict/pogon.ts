/**
 * Pravopisni pogon za Lektine provjere (audits): provjera pravopisa u cistom JS-u (dict/spell,
 * LEKTA-PRAVOPIS-JS) + hrvatski rjecnik hr-dict. Bez WebAssemblyja i bez hunspell-asm.
 *
 * Rjecnik (hr_HR.aff, hr_HR.dic) je NEPROMIJENJEN i ucitava se kao zasebna datoteka podataka;
 * vlastite dopune su u hr-dopune.ts (dopune.ts) i ulaze u provjeru tek u memoriji, nakon ucitavanja rjecnika.
 * Sve je lokalno: ni rjecnik ni tekst rada ne napustaju preglednik. Domacin daje samo `citaj`, pa nema
 * novog mreznog ni izravnog uvoza. Rjecnik: LGPL/SISSL, Denis Lackovic 2003, vidi DICTIONARY-LICENSE.txt.
 *
 * Lektin spellcheck-runner (src/, pribijen uz PRILAGODBE.patch) ocekuje modul oblika hunspell-asm
 * (`loadModule` -> `mountBuffer` + `create`). Ovaj pogon daje taj oblik nad JS provjerom, pa Lektin kod
 * ostaje kakav jest.
 */
import type { PravopisniPogon } from "../src/integration/ductura-adapteri.ts";
import { dodajDopune, HR_DOPUNE, procitajDopune } from "./dopune.ts";
import { createSpellEngine, type Speller } from "./spell/engine.ts";

export { procitajDopune };

/** Datoteke rjecnika uz ovaj modul (relativno prema `import.meta.url`). */
export const HR_DICT_DATOTEKE = {
  aff: "./hr_HR.aff",
  dic: "./hr_HR.dic",
} as const;

export interface HrDictOpcije {
  /** Bajtovi jedne datoteke rjecnika uz ovaj modul (aff ili dic), npr. iz buildove staticne datoteke. */
  citaj: (datoteka: string) => Promise<Uint8Array>;
  /** Tekst dopuna; zadano su nase dopune (hr-dopune.ts), ugradene u kod, pa se ne citaju posebno. */
  dopune?: string;
}

/** Modul u obliku koji Lektin spellcheck-runner ocekuje, nad JS provjerom; dopune ulaze preko addRoot. */
export function jsProvjeraModul(dopune: readonly string[] = []) {
  const datoteke = new Map<string, Uint8Array>();
  return {
    mountBuffer: (bajtovi: Uint8Array, ime: string) => {
      const putanja = `/${ime}`;
      datoteke.set(putanja, bajtovi);
      return putanja;
    },
    create: (affPutanja: string, dicPutanja: string): Speller => {
      const aff = datoteke.get(affPutanja);
      const dic = datoteke.get(dicPutanja);
      if (!aff || !dic) throw new Error("Datoteka rjecnika nije ucitana.");
      const provjera = createSpellEngine(aff, dic);
      dodajDopune(provjera, dopune);
      return provjera;
    },
  };
}

/**
 * Pogon za `postaviDucturaAdaptere({ poziv, pravopis })`. Rjecnik se cita nepromijenjen; dopune se
 * dodaju u svaku stvorenu provjeru preko addRoot (nista se ne zapisuje u datoteke rjecnika).
 */
export function stvoriHrDictPogon(opcije: HrDictOpcije): PravopisniPogon {
  const rijeci = procitajDopune(opcije.dopune ?? HR_DOPUNE);
  return {
    ucitajHunspell: async () => ({ loadModule: async () => jsProvjeraModul(rijeci) }),
    aff: () => opcije.citaj(HR_DICT_DATOTEKE.aff),
    dic: () => opcije.citaj(HR_DICT_DATOTEKE.dic),
  };
}
