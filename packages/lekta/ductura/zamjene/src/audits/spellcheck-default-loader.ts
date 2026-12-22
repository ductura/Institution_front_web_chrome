/**
 * Ductura: zamjena Lektinog zadanog pogona pravopisne provjere. Lektin pogon ucitava hunspell-asm (WASM) i
 * Lektin vendorani rjecnik (src/audits/hr-dict, koji paket ne nosi) preko Vite `?url` asseta i fetcha. U Ducturi
 * pravopis daje samo tvornica iz adaptera (`postaviDucturaAdaptere({ pravopis })`, dict/pogon.ts, hr-dict u
 * dict/); bez nje provjera javlja da nije dostupna i tekst nikamo ne ide. Lektin runner ovaj modul ucitava
 * dinamicki samo kad tvornica nije postavljena, pa se ovdje nista ne mijenja u Lektinoj logici.
 */
import type { SpellChecker } from './spellcheck-hr';

export async function buildDefaultHrChecker(): Promise<SpellChecker> {
  throw new Error('Pravopisna provjera nije dostupna.');
}
