/**
 * Pravopisni pogon za Lektine provjere (audits): provjera pravopisa u cistom JS-u (dict/spell,
 * LEKTA-PRAVOPIS-JS) + hrvatski rjecnik hr-dict. Bez WebAssemblyja i bez hunspell-asm.
 *
 * Rjecnik (hr_HR.aff, hr_HR.dic) je NEPROMIJENJEN i ucitava se kao zasebna datoteka podataka;
 * vlastite dopune su u hr-dopune.ts (dopune.ts) i ulaze u provjeru tek u memoriji, nakon ucitavanja rjecnika.
 * Sve je lokalno: ni rjecnik ni tekst rada ne napustaju preglednik. Domacin daje samo `citaj`, pa nema
 * novog mreznog ni izravnog uvoza. Rjecnik: LGPL/SISSL, Denis Lackovic 2003, vidi DICTIONARY-LICENSE.txt.
 *
 * Lektin spellcheck-runner od v2.2.18 prima tvornicu provjernika (`setHrCheckerFactory`, L2/DAN-1628):
 * ovaj modul daje tu tvornicu nad JS provjerom, pa runner ne ucitava ni WASM ni Lektin rjecnik, a Lektin
 * kod ostaje nepromijenjen.
 */
import type { HrCheckerFactory } from "../src/audits/spellcheck-runner.ts";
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

/** Provjera nad ucitanim bajtovima rjecnika; dopune ulaze u memoriji (datoteke rjecnika se ne mijenjaju). */
export function stvoriProvjeru(aff: Uint8Array | undefined, dic: Uint8Array | undefined, dopune: readonly string[] = []): Speller {
  if (!aff?.length || !dic?.length) throw new Error("Datoteka rjecnika nije ucitana.");
  const provjera = createSpellEngine(aff, dic);
  dodajDopune(provjera, dopune);
  return provjera;
}

/**
 * Tvornica za `postaviDucturaAdaptere({ poziv, pravopis })` (Lektin `HrCheckerFactory`). Rjecnik se cita
 * nepromijenjen; dopune se dodaju u stvorenu provjeru (nista se ne zapisuje u datoteke rjecnika).
 */
export function stvoriHrCheckerFactory(opcije: HrDictOpcije): HrCheckerFactory {
  const rijeci = procitajDopune(opcije.dopune ?? HR_DOPUNE);
  return async () => {
    const [aff, dic] = await Promise.all([opcije.citaj(HR_DICT_DATOTEKE.aff), opcije.citaj(HR_DICT_DATOTEKE.dic)]);
    const provjera = stvoriProvjeru(aff, dic, rijeci);
    return { correct: (w) => provjera.spell(w), suggest: (w) => provjera.suggest(w) };
  };
}
