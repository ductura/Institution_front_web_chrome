import { matchesIgnoringDiacritics } from "@ductura/ui";

import { operatorLogMessages as t } from "./messages.hr";
import { kindKey, kindName } from "../kind-names";
import type { OperatorLogEntry } from "./read";

export type LogRow = {
  readonly id: string;
  readonly seq: number;
  readonly at: string;
  readonly actionKey: string;
  readonly action: string;
  readonly actor: string;
  /** The institution the entry is about (its id), else null: only entries whose subject is an institution carry one. */
  readonly institution: string | null;
  readonly subjectKey: OperatorLogEntry["subjectKind"];
  readonly subject: string;
  /** ARH-E8: the person's name as one line for the filter, or null for a system job or an entry with no name. */
  readonly person: string | null;
};
export type LogFilter = { readonly institution: string; readonly what: string; readonly subject: string; readonly person: string };
export const NO_FILTER: LogFilter = { institution: "", what: "", subject: "", person: "" };
export const PAGE_SIZE = 25;

const nameOf = (entry: OperatorLogEntry) => (entry.actorName ? `${entry.actorName.givenName} ${entry.actorName.familyName}`.trim() : "");

/** Who acted: the name with the role, the role alone, or the system job; never an address. */
function actorOf(entry: OperatorLogEntry): string {
  if (entry.actorKind === "system") return entry.systemJob === null ? t.system : t.systemJob.replace("{job}", t.jobs[entry.systemJob]);
  const role = entry.actorRole === null ? t.noRole : t.roles[entry.actorRole];
  const name = nameOf(entry);
  return name === "" ? role : t.actorWithRole.replace("{name}", name).replace("{role}", role);
}

/** The short form of an institution id, so the list and the filter name it the same way. */
export const institutionLabel = (id: string) => t.institutionName.replace("{id}", id.slice(0, 8));

/** One row per entry, newest first (the server's sequence number breaks ties). */
export function rowsOf(entries: readonly OperatorLogEntry[]): LogRow[] {
  return [...entries]
    .sort((a, b) => b.seq - a.seq)
    .map((entry) => {
      const institution = entry.subjectKind === "institution" ? entry.subjectId : null;
      return {
        id: String(entry.seq),
        seq: entry.seq,
        at: entry.at,
        actionKey: kindKey(t.actions, entry["action"]),
        action: kindName(t.actions, entry["action"]),
        actor: actorOf(entry),
        institution,
        subjectKey: entry.subjectKind,
        subject: institution !== null ? institutionLabel(institution) : t.subjects[entry.subjectKind],
        person: nameOf(entry) || null,
      };
    });
}

/** The institutions that appear in the loaded rows, as filter options (sorted by label). */
export function institutionOptions(rows: readonly LogRow[]): { value: string; label: string }[] {
  const ids = new Set<string>();
  for (const row of rows) if (row.institution !== null) ids.add(row.institution);
  return [...ids].map((value) => ({ value, label: institutionLabel(value) })).sort((a, b) => a.label.localeCompare(b.label));
}

export const isFiltering = (filter: LogFilter) => filter.institution !== "" || filter.what !== "" || filter.subject !== "" || filter.person.trim() !== "";

/** Rows that match every filter that is set; the person filter ignores case and diacritics and never matches a row without a name. */
export function filterRows(rows: readonly LogRow[], filter: LogFilter): LogRow[] {
  const person = filter.person.trim();
  return rows.filter((row) =>
    (filter.institution === "" || row.institution === filter.institution) &&
    (filter.what === "" || row.actionKey === filter.what) &&
    (filter.subject === "" || row.subjectKey === filter.subject) &&
    (person === "" || (row.person !== null && matchesIgnoringDiacritics(row.person, person))));
}

export type PageView<T> = { readonly page: number; readonly pages: number; readonly from: number; readonly to: number; readonly total: number; readonly items: T[] };

/** The 1-based `page` of `rows`, clamped into range; an empty list is one empty page. */
export function pageOf<T>(rows: readonly T[], page: number, size: number = PAGE_SIZE): PageView<T> {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const at = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
  const start = (at - 1) * size;
  const items = rows.slice(start, start + size);
  return { page: at, pages, from: items.length === 0 ? 0 : start + 1, to: start + items.length, total: rows.length, items };
}
