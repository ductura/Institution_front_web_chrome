import { DATE_FORMATS, formatDate, formatDateTime, TIME_FORMATS, ZAGREB, type DateFormat, type DateOptions, type TimeFormat, type UiLocale } from "@ductura/ui";

/**
 * POST-WEB-REGIJA: the person's region, read from the four personal keys of
 * the contract (`locale.*`, group "region"). React-free, so a deadline and the
 * preview are tested without a page.
 */
export const REGION_KEYS = {
  timeZone: "locale.time_zone",
  dateFormat: "locale.date_format",
  timeFormat: "locale.time_format",
  weekStart: "locale.week_start",
} as const;

/** The zones the contract allows, in its order (Zagreb first). */
export const TIME_ZONES = [
  "Europe/Zagreb", "UTC", "Europe/Amsterdam", "Europe/Athens", "Europe/Belgrade", "Europe/Berlin", "Europe/Brussels",
  "Europe/Bucharest", "Europe/Budapest", "Europe/Copenhagen", "Europe/Dublin", "Europe/Helsinki", "Europe/Istanbul",
  "Europe/Kyiv", "Europe/Lisbon", "Europe/Ljubljana", "Europe/London", "Europe/Madrid", "Europe/Oslo", "Europe/Paris",
  "Europe/Prague", "Europe/Rome", "Europe/Sarajevo", "Europe/Skopje", "Europe/Sofia", "Europe/Stockholm", "Europe/Vienna",
  "Europe/Warsaw", "Europe/Zurich",
] as const;
export type TimeZone = (typeof TIME_ZONES)[number];

export const WEEK_STARTS = ["monday", "sunday"] as const;
export type WeekStart = (typeof WEEK_STARTS)[number];

/**
 * The zone of the institution. The client has no institution zone from the
 * server yet; every pilot institution keeps Zagreb time (DAN-700).
 */
export const INSTITUTION_ZONE: TimeZone = ZAGREB;

export type Region = {
  readonly timeZone: TimeZone;
  readonly dateFormat: DateFormat;
  readonly timeFormat: TimeFormat;
  readonly weekStart: WeekStart;
};

/** The contract's defaults: what a person who never chose anything reads. */
export const DEFAULT_REGION: Region = { timeZone: ZAGREB, dateFormat: "dd.mm.yyyy", timeFormat: "24h", weekStart: "monday" };

/** A value from the server or the copy, kept only when the contract allows it. */
export function oneOf<V extends string>(values: readonly V[], value: unknown, fallback: V): V {
  return values.find((v) => v === value) ?? fallback;
}

export function regionOf(raw: { readonly [K in keyof Region]?: unknown }): Region {
  return {
    timeZone: oneOf(TIME_ZONES, raw.timeZone, DEFAULT_REGION.timeZone),
    dateFormat: oneOf(DATE_FORMATS, raw.dateFormat, DEFAULT_REGION.dateFormat),
    timeFormat: oneOf(TIME_FORMATS, raw.timeFormat, DEFAULT_REGION.timeFormat),
    weekStart: oneOf(WEEK_STARTS, raw.weekStart, DEFAULT_REGION.weekStart),
  };
}

/**
 * The date formatters a pure model takes, so it needs no hook: the screen passes
 * `useRegion(...)`, a model called without one writes the defaults (Zagreb, d.m.y, 24 h).
 */
export type Stamp = {
  readonly date: (instant: Date | string | number) => string;
  readonly dateTime: (instant: Date | string | number) => string;
  readonly deadline: (instant: Date | string | number) => string;
  /** "+02:00": the offset of the zone the other three write in, so a repeated hour can be told apart. */
  readonly offset: (instant: Date | string | number) => string;
};

export function zoneOffset(instant: Date | string | number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(new Date(instant));
  return parts.find((p) => p.type === "timeZoneName")?.value.slice(3) || "+00:00";
}

export const DEFAULT_STAMP: Stamp = {
  date: (instant) => formatDate(instant, "hr"),
  dateTime: (instant) => formatDateTime(instant, "hr"),
  deadline: (instant) => formatDateTime(instant, "hr"),
  offset: (instant) => zoneOffset(instant, ZAGREB),
};

export function dateOptions(region: Region): DateOptions {
  return { timeZone: region.timeZone, dateFormat: region.dateFormat, timeFormat: region.timeFormat };
}

/**
 * The default format as running text writes it: "09.12.2026." reads "9. 12. 2026.".
 * A format the person chose instead has no such shape and stays as it is.
 */
export const spacedDate = (shown: string): string => shown.replace(/\b0?(\d{1,2})\.0?(\d{1,2})\.(\d{4})/, "$1. $2. $3");

/** "Zagreb", "London", "UTC": the city of a zone, for the list and the deadline. */
export function zoneName(zone: string): string {
  return (zone.split("/").pop() ?? zone).replace(/_/g, " ");
}

/**
 * Croatian has its own names for some of these cities; the rest, and every
 * name in English, are the city of the zone. Place names, not interface
 * text, so they live here and not in the message tables.
 */
const CROATIAN_CITIES: Partial<Record<TimeZone, string>> = {
  "Europe/Athens": "Atena", "Europe/Belgrade": "Beograd", "Europe/Brussels": "Bruxelles",
  "Europe/Bucharest": "Bukurešt", "Europe/Budapest": "Budimpešta", "Europe/Copenhagen": "Kopenhagen",
  "Europe/Kyiv": "Kijev", "Europe/Lisbon": "Lisabon", "Europe/Paris": "Pariz", "Europe/Prague": "Prag",
  "Europe/Rome": "Rim", "Europe/Sofia": "Sofija", "Europe/Vienna": "Beč", "Europe/Warsaw": "Varšava",
  "Europe/Zurich": "Zürich",
};

/** The zone as the person's language names it: "Beč" in Croatian, "Vienna" in English. */
export function zoneLabel(zone: TimeZone, locale: UiLocale): string {
  return (locale === "hr" ? CROATIAN_CITIES[zone] : undefined) ?? zoneName(zone);
}

/**
 * A deadline as the person reads it, and, when their zone is not the
 * institution's, also as the institution set it: the day of the deadline is
 * always there in the institution's own clock, so a zone never moves it.
 */
export function formatDeadline(instant: Date | string | number, locale: UiLocale, region: Region): string {
  const own = formatDateTime(instant, locale, dateOptions(region));
  if (own === "" || region.timeZone === INSTITUTION_ZONE) return own;
  const there = formatDateTime(instant, locale, { ...dateOptions(region), timeZone: INSTITUTION_ZONE });
  return `${own} (${zoneName(INSTITUTION_ZONE)}: ${there})`;
}
