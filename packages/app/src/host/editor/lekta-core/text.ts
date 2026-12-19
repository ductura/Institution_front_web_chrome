// Text helpers taken from Lekta (src/analysis/heading-structure.ts and required-sections-structure.ts, pin in
// packages/lekta/LEKTA-PIN.json). identity.test.ts runs both side by side, so a drift fails the test.

/** The number a heading starts with ("2.", "2.1", "IV."), or null. Lekta: headingNumberPrefix. */
export function headingNumberPrefix(text: string): string | null {
  return text.match(/^\s*((?:(?:\d+\.){1,8}\d*|[IVXLCDM]+)(?:[.)])?)\s+/i)?.[1] ?? null;
}

/** Lekta: normalize (required-sections-structure.ts). Case, diacritics, dashes and punctuation are ignored. */
export function normalize(value: string): string {
  return value.toLocaleLowerCase("hr-HR").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\u2013\u2014]/g, "-")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

/** Lekta: normalizedWithoutLeadingNumber. The strip runs on the raw text, before `normalize` removes the punctuation. */
export function normalizedWithoutLeadingNumber(raw: string): string {
  return normalize(raw.replace(/^(?:(?:Poglavlje|POGLAVLJE|Chapter|CHAPTER|Dio|DIO|Part|PART)\s+)?(?:[0-9]+(?:[.][0-9]+)*[.)]?|[IVXLCDM]+[.)]?|[A-ZČĆŽŠĐ][.)])\s+/, ""));
}

/** Lekta: matchesAlias. A heading answers an alias when it is the alias or starts with it, number or not. */
export function matchesAlias(rawText: string, normalizedAliases: readonly string[]): boolean {
  const text = normalize(rawText);
  const bare = normalizedWithoutLeadingNumber(rawText);
  return normalizedAliases.some((alias) => text === alias || text.startsWith(`${alias} `) || bare === alias || bare.startsWith(`${alias} `));
}

/** Same definition of a word as the format check: a run of non-space characters that holds a letter or a digit. */
export const countWords = (text: string): number => text.split(/\s+/u).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;

/** The heading that opens the list of sources; the word count and the body checks leave what follows out. */
export const LITERATURE = /^(?:\d+(?:\.\d+)*\.?\s*)?(?:literatura|popis literature|bibliografija|izvori|popis izvora|reference)\s*$/iu;

/** A citation typed as text: "(Autor, 2020)", "(Ogledni i Drugi, 2019a)". Shared with the marks in the text. */
export const PLAIN_CITE = /\(\p{Lu}[^()\d￼]{1,40},\s*\d{4}[a-z]?\)/gu;
