// NF-A-UVOZ-NASTAVNIKA-WEB: pure model of the teacher import preview (no network).
import { teacherImportMessages as m } from "./messages.hr";

export interface PreviewRow { readonly status: string; readonly reason?: string | null }

const own = (table: Readonly<Record<string, string>>, key: string | null | undefined): string | undefined =>
  key && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;

export const statusText = (status: string): string => own(m.status, status) ?? m.unknownReason;

/** Croatian text for a review reason; an unknown or missing reason never renders as empty. */
export const reasonText = (reason: string | null | undefined): string => own(m.reason, reason) ?? m.unknownReason;

export interface Counts { readonly new: number; readonly already_imported: number; readonly unsuitable: number; readonly total: number }

/** Totals per state computed from the rows; a row with an unknown state counts as unsuitable. */
export const countByStatus = (rows: readonly PreviewRow[]): Counts => {
  let n = 0, a = 0, u = 0;
  for (const r of rows) {
    if (r.status === "new") n += 1;
    else if (r.status === "already_imported") a += 1;
    else u += 1;
  }
  return { new: n, already_imported: a, unsuitable: u, total: n + a + u };
};

export const countsSummary = (c: Counts): readonly string[] => [
  m.counts.new(c.new), m.counts.already_imported(c.already_imported), m.counts.unsuitable(c.unsuitable), m.counts.total(c.total),
];

/** Only a row that is new can be imported; no new row, no confirmation. */
export const hasNewTeachers = (c: Counts): boolean => c.new > 0;
