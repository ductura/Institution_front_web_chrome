// Types of ./tablica.mjs for the host (see the comment there); tablica.test.ts runs the real functions.
export interface TableNumbers { readonly rows: readonly (readonly string[])[]; readonly header: boolean; readonly title: string }
export interface OutsideNumber { raw: string; from: number; to: number }

/** The values a text holds; "1.250" is read as 1250 and as 1,25. */
export function valuesIn(text: string): Set<number>;
/** The numbers of the sentence that none of the tables holds or gives, with their offsets in the sentence; `checked` counts the numbers really compared; one that fits only in a unit the table does not name is in neither. */
export function numbersOutsideTables(sentence: string, tables: readonly TableNumbers[], elsewhere: ReadonlySet<number>): { checked: number; outside: OutsideNumber[] };
