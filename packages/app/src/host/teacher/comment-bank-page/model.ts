// "Banka komentara" page (FUN-BANKA-WEB-STRANICA): the rules around the teacher's own bank that the
// shared comment-bank model does not hold. The list, search and the writes are comment-bank/model.ts.
import { isMine, type BankEntry } from "../comment-bank/model";

/** The server holds at most this many entries per teacher (N-03). */
export const BANK_MAX = 200;
export const BANK_PATH = "/nastavnik/banka-komentara";

/** A new entry is offered only while the bank has room; the server refuses the 201st. Entries other teachers share do not count. */
export const bankHasRoom = (entries: readonly BankEntry[]): boolean => entries.filter(isMine).length < BANK_MAX;

/**
 * The list after the server named an entry saved, changed or removed; the list never changes before that.
 * A changed entry keeps what the change did not name (its sharing).
 */
export const withEntry = (entries: readonly BankEntry[], entry: BankEntry): readonly BankEntry[] =>
  entries.some((e) => e.id === entry.id) ? entries.map((e) => (e.id === entry.id ? { ...e, ...entry } : e)) : [...entries, entry];
export const withoutEntry = (entries: readonly BankEntry[], id: string): readonly BankEntry[] => entries.filter((e) => e.id !== id);
