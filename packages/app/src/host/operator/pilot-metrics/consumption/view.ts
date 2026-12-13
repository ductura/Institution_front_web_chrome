import { consumptionMessages as t } from "./messages.hr";
import type { UsageData, UsageRead } from "./read";

export const MAX_INSTITUTIONS = 5;
export const MONTH_CHOICES = [3, 6, 12] as const;
/** The share of seats from which the page warns (NF-O-POTROSNJA-WEB: 80 % of the seats). */
export const WARN_SHARE = 0.8;
const SLUG = /^[a-z0-9-]{2,32}$/;

/** The institution marks typed in the field: split on space, comma or semicolon, no repeats; `bad` are those outside the contract. */
export function parseSlugs(text: string): { slugs: string[]; bad: string[] } {
  const parts = [...new Set(text.split(/[\s,;]+/).filter((part) => part !== ""))];
  return { slugs: parts.filter((part) => SLUG.test(part)), bad: parts.filter((part) => !SLUG.test(part)) };
}

/** The last `count` months up to and including the one of `now` (Europe/Zagreb), newest first, as YYYY-MM. */
export function lastMonths(now: Date, count: number): string[] {
  const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "Europe/Zagreb" }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")?.value);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  return Array.from({ length: count }, (_, i) => {
    const index = year * 12 + (month - 1) - i;
    return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
  });
}

export type Warning = { readonly kind: "seats" | "full" | "refused"; readonly text: string };

type Seat = NonNullable<UsageData["seats"]>[number];

/** A role with a limit at or above 80 % is "near", at or above 100 % "full"; no limit (null) or a limit of 0 never warns. */
function seatWarning(seat: Seat): Warning | null {
  if (seat.allowed === null || seat.allowed === 0) return null;
  const text = (template: string) =>
    template.replace("{role}", t.roles[seat.role]).replace("{occupied}", String(seat.occupied)).replace("{allowed}", String(seat.allowed));
  if (seat.occupied >= seat.allowed) return { kind: "full", text: text(t.seatsFull) };
  if (seat.occupied >= seat.allowed * WARN_SHARE) return { kind: "seats", text: text(t.seatsWarning) };
  return null;
}

export function warningsOf(data: UsageData): Warning[] {
  const found = (data.seats ?? []).map(seatWarning).filter((w): w is Warning => w !== null);
  if (data.assistant.refusedRequests > 0) found.push({ kind: "refused", text: t.refusedWarning.replace("{n}", String(data.assistant.refusedRequests)) });
  return found;
}

export type Cell = { readonly state: "loading" } | { readonly state: "denied" | "missing" | "unavailable" } | { readonly state: "ready"; readonly data: UsageData };
export type UsageRow = {
  readonly id: string;
  readonly institution: string;
  readonly month: string;
  readonly cell: Cell;
  readonly warnings: readonly Warning[];
};

export function cellOf(read: UsageRead | undefined): Cell {
  if (read === undefined) return { state: "loading" };
  return read.kind === "ready" ? { state: "ready", data: read.data } : { state: read.kind };
}

/** Rows by institution (in the order typed), then month newest first. */
export function rowsOf(slugs: readonly string[], months: readonly string[], reads: ReadonlyMap<string, UsageRead>): UsageRow[] {
  return slugs.flatMap((slug) => months.map((month) => {
    const id = `${slug}|${month}`;
    const cell = cellOf(reads.get(id));
    return { id, institution: slug, month, cell, warnings: cell.state === "ready" ? warningsOf(cell.data) : [] };
  }));
}

/** Every row that has a warning, for the list above the table. */
export function warningLines(rows: readonly UsageRow[]): string[] {
  return rows.flatMap((row) => row.warnings.map((w) => t.warningLine.replace("{institution}", row.institution).replace("{month}", row.month).replace("{text}", w.text)));
}

/** Seats of a month: the sum of the roles, with the limit only when every role has one. */
export function seatsText(data: UsageData): string {
  if (data.seats === null) return t.seatsUnknown;
  const occupied = data.seats.reduce((sum, seat) => sum + seat.occupied, 0);
  if (data.seats.some((seat) => seat.allowed === null)) return t.seatsNoLimit.replace("{occupied}", String(occupied));
  const allowed = data.seats.reduce((sum, seat) => sum + (seat.allowed ?? 0), 0);
  return t.seatsOf.replace("{occupied}", String(occupied)).replace("{allowed}", String(allowed));
}

export function requestsOf(data: UsageData): number {
  return data.assistant.providers.reduce((sum, provider) => sum + provider.requests, 0);
}
export function costMicroEur(data: UsageData): number {
  return data.assistant.providers.reduce((sum, provider) => sum + provider.estimatedCostMicroEur, 0);
}
