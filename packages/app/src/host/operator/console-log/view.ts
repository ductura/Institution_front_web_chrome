import { matchesIgnoringDiacritics } from "@ductura/ui";

import { consoleLogMessages as t } from "./messages.hr";
import type { ConsoleLogEntry, Period } from "./read";

export type ConsoleRow = {
  readonly id: number;
  readonly at: string;
  readonly actionKey: ConsoleLogEntry["action"];
  readonly action: string;
  readonly subjectKey: ConsoleLogEntry["subjectKind"];
  readonly subject: string;
  readonly actor: string;
  /** The person's name as one line for the filter, or null for a system job or an entry with no name. */
  readonly person: string | null;
};

export type ConsoleFilter = { readonly person: string; readonly action: string; readonly subject: string };
export const NO_FILTER: ConsoleFilter = { person: "", action: "", subject: "" };

const nameOf = (entry: ConsoleLogEntry): string | null => {
  if (entry.actorName === null) return null;
  const name = `${entry.actorName.givenName} ${entry.actorName.familyName}`.trim();
  return name === "" ? null : name;
};

function actorOf(entry: ConsoleLogEntry, name: string | null): string {
  const role = entry.actorRole === null ? null : t.roles[entry.actorRole];
  if (name !== null) return role === null ? name : `${name} (${role})`;
  if (entry.actorKind === "system") return entry.systemJob === null ? t.system : t.systemJob.replace("{job}", t.jobs[entry.systemJob]);
  return role ?? t.unknownActor;
}

/** One row per entry, newest first (by the server's sequence number). Identifiers, devices and requests are not shown. */
export function rowsOf(entries: readonly ConsoleLogEntry[]): ConsoleRow[] {
  return [...entries].sort((a, b) => b.seq - a.seq).map((entry) => {
    const name = nameOf(entry);
    return {
      id: entry.seq,
      at: entry.at,
      actionKey: entry.action,
      action: t.actions[entry.action],
      subjectKey: entry.subjectKind,
      subject: entry.subjectKind === "none" ? t.noSubject : t.subjects[entry.subjectKind],
      actor: actorOf(entry, name),
      person: name,
    };
  });
}

export const isFiltering = (filter: ConsoleFilter): boolean => filter.person.trim() !== "" || filter.action !== "" || filter.subject !== "";

/** Rows that match every filter that is set; the person filter ignores case and diacritics and never matches a row without a name. */
export function filterRows(rows: readonly ConsoleRow[], filter: ConsoleFilter): ConsoleRow[] {
  return rows.filter((row) =>
    (filter.action === "" || row.actionKey === filter.action) &&
    (filter.subject === "" || row.subjectKey === filter.subject) &&
    (filter.person.trim() === "" || (row.person !== null && matchesIgnoringDiacritics(row.person, filter.person.trim()))));
}

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** `YYYY-MM-DD` of `date` in the browser's own calendar (what a date field shows). */
export const dayOf = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

/** The default window: the last seven days including today. */
export const defaultDays = (now: Date): { from: string; to: string } => ({ from: dayOf(new Date(now.getTime() - 6 * DAY_MS)), to: dayOf(now) });

/**
 * The whole days `from`..`to` (both included) as an instant range, or null when either is not a real day or the
 * start is after the end. The end never runs past `now`, so a day still in progress is read up to this moment.
 */
export function periodOf(from: string, to: string, now: Date): Period | null {
  const parse = (value: string, end: boolean): Date | null => {
    const m = DAY.exec(value);
    if (m === null) return null;
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const date = end ? new Date(y, mo - 1, d, 23, 59, 59, 999) : new Date(y, mo - 1, d, 0, 0, 0, 0);
    return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
  };
  const start = parse(from, false);
  const end = parse(to, true);
  if (start === null || end === null || start.getTime() > end.getTime()) return null;
  return { from: start, to: end.getTime() > now.getTime() ? now : end };
}
