import { actionLogMessages as t } from "./messages.hr";
import { kindKey, kindName, OTHER_KIND, type KindNames } from "../kind-names";
import type { ActionLogEntry } from "./read";

export type ActionRow = {
  readonly id: string;
  readonly entry: ActionLogEntry;
  readonly at: string;
  readonly actionKey: string;
  readonly action: string;
  readonly actorRole: ActionLogEntry["actorRole"];
  /** The person's name with the role when the server gave a name, otherwise the role in words. */
  readonly actor: string;
  readonly actorName: string | null;
  readonly subject: string;
};

export type ActionFilter = { readonly what: string; readonly role: string; readonly name: string };
export const NO_FILTER: ActionFilter = { what: "", role: "", name: "" };
export const PAGE_SIZE = 25;

/** The name as sent, or null when there is none (absent, null or blank): the page then says the role only. */
const nameOf = (entry: ActionLogEntry): string | null => entry.actorName?.trim() || null;

/** One row per entry, newest first; a name appears only for the staff member who acted, never for a student. */
export function rowsOf(entries: readonly ActionLogEntry[], names: KindNames = t.actions): ActionRow[] {
  return [...entries]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((entry, index) => {
      const name = nameOf(entry);
      const role = t.roles[entry.actorRole];
      return {
        id: `${entry.at}#${index}`,
        entry,
        at: entry.at,
        actionKey: kindKey(names, entry.action),
        action: kindName(names, entry.action),
        actorRole: entry.actorRole,
        actor: name === null ? role : t.actorWithRole.replace("{name}", name).replace("{role}", role),
        actorName: name,
        subject: entry.subjectRole === null ? t.noSubject : t.roles[entry.subjectRole],
      };
    });
}

export const isFiltering = (filter: ActionFilter): boolean => filter.what !== "" || filter.role !== "" || filter.name.trim() !== "";

/**
 * The part of a name to ask the server for, or "" when it is too short to ask: the server takes two characters or more
 * beside spaces and diacritical marks (counted after NFKD, so a stand-alone accent is no character), and no control character. It ignores case and diacritics itself.
 */
export function askedName(typed: string): string {
  const name = typed.replace(/\p{Cc}/gu, " ").trim();
  return [...name.normalize("NFKD").replace(/[\p{M}\s]/gu, "")].length < 2 ? "" : name;
}
/** Something is typed, but not enough to search by. */
export const isNameTooShort = (typed: string): boolean => typed.trim() !== "" && askedName(typed) === "";

export type PageView = { readonly page: number; readonly pages: number; readonly from: number; readonly to: number };

/** Which entries of `total` the 1-based `page` shows; the page is clamped into range and an empty list is one empty page. */
export function pageOf(total: number, page: number, size: number = PAGE_SIZE): PageView {
  const pages = Math.max(1, Math.ceil(total / size));
  const at = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
  return { page: at, pages, from: total === 0 ? 0 : (at - 1) * size + 1, to: Math.min(at * size, total) };
}

/**
 * The kinds the filter offers. The server filters the whole log, so every named kind is offered, also one that is not on
 * the page in view; "other" is no kind of the server's and cannot be asked for.
 */
export const kindFilterOptions = (names: KindNames): { value: string; label: string }[] =>
  Object.entries(names).filter(([value]) => value !== OTHER_KIND).map(([value, label]) => ({ value, label }));

export const CHART_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;
const zagrebDay = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Europe/Zagreb" });
const dayName = new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "numeric", timeZone: "UTC" });
/** The Zagreb calendar day of an instant, as that day's midnight in UTC, so whole days add without clock changes. */
const dayOf = (at: string): number => Date.parse(`${zagrebDay.format(new Date(at))}T00:00:00Z`);

export type DayBar = { id: string; label: string; value: number };

/**
 * OP-EKRAN-DNEVNIK: actions per Zagreb day, counted only from the rows given. The row ends at the newest action
 * and starts at the oldest one, but at most CHART_DAYS earlier (`cut` says that older rows are left out).
 */
export function actionsPerDay(rows: readonly ActionRow[]): { bars: DayBar[]; cut: boolean } {
  const days = rows.map((row) => dayOf(row.at));
  if (days.length === 0) return { bars: [], cut: false };
  const last = days.reduce((a, b) => Math.max(a, b));
  const oldest = days.reduce((a, b) => Math.min(a, b));
  const first = Math.max(oldest, last - (CHART_DAYS - 1) * DAY);
  const counts = new Map<number, number>();
  for (const day of days) counts.set(day, (counts.get(day) ?? 0) + 1);
  const bars: DayBar[] = [];
  for (let day = first; day <= last; day += DAY) bars.push({ id: String(day), label: dayName.format(new Date(day)), value: counts.get(day) ?? 0 });
  return { bars, cut: oldest < first };
}
