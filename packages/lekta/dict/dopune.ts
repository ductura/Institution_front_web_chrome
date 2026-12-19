/**
 * Our own additions to the Croatian dictionary hr-dict (LEKTA-PRAVOPIS-DOPUNE). The dictionary files
 * (hr_HR.aff, hr_HR.dic) stay byte for byte unchanged; the additions are a separate file of ours,
 * hr-dopune.ts, with the source of every entry in hr-dopune-izvori.tsv (how to add a word: README.md).
 *
 * An entry is written as in the .dic: `riječ/ZASTAVICE`, with the flags of an hr-dict model word of the
 * same paradigm, so the word inflects. Additions only add words: Speller.addRoot refuses anything that
 * would change a verdict of the dictionary. Lekta's checks (pogon.ts) and the editor
 * (src/components/editor/spelling) load the same list, bundled with the code: no extra request.
 */
import { HR_DOPUNE } from "./hr-dopune.ts";

export { HR_DOPUNE };

/** Entries from text: one per line; empty lines and lines starting with # are skipped, repeats once. */
export function procitajDopune(tekst: string): string[] {
  const unosi = new Set<string>();
  for (const redak of tekst.replace(/\r/g, "").split("\n")) {
    const r = redak.trim();
    if (r && !r.startsWith("#")) unosi.add(r);
  }
  return [...unosi];
}

export interface DodaneDopune {
  dodano: string[];
  odbijeno: { unos: string; razlog: string }[];
}

/** Adds the entries to a checker; whatever the checker refuses is listed, never thrown. */
export function dodajDopune(
  provjera: { addRoot(unos: string): string | null },
  unosi: readonly string[] = procitajDopune(HR_DOPUNE),
): DodaneDopune {
  const rez: DodaneDopune = { dodano: [], odbijeno: [] };
  for (const unos of unosi) {
    const razlog = provjera.addRoot(unos);
    if (razlog === null) rez.dodano.push(unos);
    else rez.odbijeno.push({ unos, razlog });
  }
  return rez;
}
