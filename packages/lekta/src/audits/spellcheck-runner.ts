/**
 * Lijeni loader + pokretac hrvatske pravopisne provjere za preglednik. Koristi PRAVI Hunspell u WASM-u
 * (hunspell-asm) i hrvatski rjecnik (hr-dict, LGPL-2.1/SISSL), pa checking prepusta cistoj jezgri
 * (spellcheck-hr.ts). Sve je lokalno: doslovni tekst rada nikad ne napusta preglednik. Ucitava se TEK
 * na opt-in klik, pa glavni bundle ostaje lagan, a analiza .docx ovo NIKAD ne zove.
 *
 * Ductura: pogon (modul hunspell-asm) i bajtove rjecnika daje pravopisni adapter
 * (integration/ductura-adapteri.ts) umjesto Lektina staticnog asseta i izravnog dohvata. Isti pogon i
 * isti rjecnik daju isti ishod kao u Lekti; bez postavljenog adaptera provjera javlja da nije dostupna.
 *
 * KLJUCNO (zasto pravi Hunspell, a ne nspell): hrvatski `.aff` koristi FLAG long + AF alias tablicu +
 * COMPOUND pravila; nspell to ne razrjesuje pa lazno oznacava flektirane oblike (znanost, istrazivanje,
 * automobili...). hunspell-asm implementira puni Hunspell affix pa je pokrivenost ispravna.
 */
import { zadaniPravopisniPogon } from '../integration/ductura-adapteri';
import { runSpellcheckHr, type SpellChecker, type SpellParagraph, type SpellResult, type SpellcheckOptions } from './spellcheck-hr';

// Jednom ucitan Hunspell + rjecnik ostaju u memoriji za ovu sesiju (ponovna provjera je trenutna).
let _checker: SpellChecker | null = null;
let _loading: Promise<SpellChecker> | null = null;

async function buildChecker(): Promise<SpellChecker> {
  const pogon = zadaniPravopisniPogon();
  if (!pogon) throw new Error('Pravopisna provjera nije dostupna.');
  const [{ loadModule }, aff, dic] = await Promise.all([
    pogon.ucitajHunspell(),
    pogon.aff(),
    pogon.dic(),
  ]);
  const factory = await loadModule();
  const affPath = factory.mountBuffer(aff, 'hr_HR.aff');
  const dicPath = factory.mountBuffer(dic, 'hr_HR.dic');
  const hunspell = factory.create(affPath, dicPath);
  return {
    correct: (w: string) => hunspell.spell(w),
    suggest: (w: string) => hunspell.suggest(w),
  };
}

/** Ucitaj (jednom) i vrati provjernik. Visestruki paralelni pozivi dijele isti loading promise. */
export function loadHrChecker(): Promise<SpellChecker> {
  if (_checker) return Promise.resolve(_checker);
  if (!_loading) {
    _loading = buildChecker().then(
      (c) => {
        _checker = c;
        return c;
      },
      (err) => {
        _loading = null; // dopusti ponovni pokusaj nakon greske (npr. mrezni pad asseta)
        throw err;
      },
    );
  }
  return _loading;
}

/** Lijeno ucitaj hrvatski Hunspell i pokreni pravopisnu provjeru nad odlomcima. */
export async function runHrSpellcheck(paragraphs: SpellParagraph[], opts?: SpellcheckOptions): Promise<SpellResult> {
  const checker = await loadHrChecker();
  return runSpellcheckHr(paragraphs, checker, opts);
}
