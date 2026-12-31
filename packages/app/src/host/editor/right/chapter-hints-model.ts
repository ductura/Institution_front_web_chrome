// ED-CIJELI D38 (prototype right.js vContext, hintRows): the notes of the chapter under the cursor for the
// "Uz tekst" layout. Pure: it only picks and names hints that `findHints` already found.
import type { Hint } from "../hints/hints-model";

export const CHAPTER_HINT_ROWS = 4;

const NAMES: Record<Hint["kind"], string> = {
  claim: "Tvrdnja traži izvor", long: "Duga rečenica", abbr: "Kratica bez punog naziva", term: "Pojam bez definicije",
  colloq: "Razgovorni izraz", absolute: "Preapsolutna tvrdnja", first: "Prvo lice", passive: "Pasiv u nizu",
  trans: "Prijelaz", short: "Dvije kratke rečenice", typo: "Oblik znaka",
};

export type ChapterHint = { readonly hint: Hint; readonly label: string };

/** The hints inside [from, to), in text order; `null` scope means the whole work. */
export function chapterHints(hints: readonly Hint[], scope: { from: number; to: number } | null): ChapterHint[] {
  return hints
    .filter((h) => scope === null || (h.from >= scope.from && h.from < scope.to))
    .sort((a, b) => a.from - b.from)
    .map((hint) => ({ hint, label: hint.kind === "term" && hint.sub === "early" ? "Pojam prije definicije" : NAMES[hint.kind] }));
}

export const chapterHintsHr = {
  all: (n: number) => `Sve napomene (${n})`,
  more: (n: number) => `Još ${n}`,
  jump: "Idi na mjesto u tekstu",
  // prototype right.js 133: the empty line under "Za pogledati u tekstu".
  none: "Nema napomena.",
  // prototype right.js 107: opens Pregled with the scope on the whole work.
  wholeWork: "Provjere cijelog rada i pravila",
} as const;
