import type { UiLocale } from "./locale";

/**
 * Dates and numbers by interface language (D-70, M11.5 criterion 3).
 *
 * The words and separators come from the tables below, not from the
 * runtime's locale data, so a date reads the same in every browser and on
 * the server ("21. studenoga 2026." in Croatian, "21 November 2026" in
 * English). Intl is used only for the numeric wall clock in Europe/Zagreb:
 * the student and the teacher of the pilot read the same clock on a deadline,
 * whatever the zone of the device (DAN-700).
 */
const MONTHS: Readonly<Record<UiLocale, readonly string[]>> = {
  hr: ["siječnja", "veljače", "ožujka", "travnja", "svibnja", "lipnja", "srpnja", "kolovoza", "rujna", "listopada", "studenoga", "prosinca"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};

const SEPARATORS: Readonly<Record<UiLocale, { readonly group: string; readonly decimal: string }>> = {
  hr: { group: ".", decimal: "," },
  en: { group: ",", decimal: "." },
};

export const ZAGREB = "Europe/Zagreb";

export type Wall = { readonly year: number; readonly month: number; readonly day: number; readonly hour: number; readonly minute: number };

/** The shapes of a date a person may choose (POST-WEB-REGIJA, `locale.date_format`). */
export const DATE_FORMATS = ["dd.mm.yyyy", "yyyy-mm-dd", "d.month.yyyy"] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];
/** The clocks a person may choose (`locale.time_format`). */
export const TIME_FORMATS = ["24h", "12h"] as const;
export type TimeFormat = (typeof TIME_FORMATS)[number];

/**
 * How a person reads dates. Every field is optional and the defaults are the
 * output of before (Zagreb, month in words, 24 hours), so a caller that passes
 * nothing, such as an export or the evidence, never changes.
 */
export type DateOptions = { readonly timeZone?: string; readonly dateFormat?: DateFormat; readonly timeFormat?: TimeFormat };

const wallFormats = new Map<string, Intl.DateTimeFormat>();

function wallFormatOf(timeZone: string): Intl.DateTimeFormat {
  const known = wallFormats.get(timeZone);
  if (known) return known;
  let made: Intl.DateTimeFormat;
  try {
    made = new Intl.DateTimeFormat("en-US", {
      timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23",
    });
  } catch {
    // A zone this runtime does not know reads as Zagreb, never as a broken page.
    return timeZone === ZAGREB ? wallFormatOf("UTC") : wallFormatOf(ZAGREB);
  }
  wallFormats.set(timeZone, made);
  return made;
}

/** The wall clock of an instant in a zone (Zagreb by default), or null for an invalid instant. */
function wallIn(instant: Date | string | number, timeZone: string = ZAGREB): Wall | null {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) return null;
  const parts = wallFormatOf(timeZone).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day"), hour: part("hour") % 24, minute: part("minute") };
}

/** The Zagreb wall clock of an instant, or null for an invalid one. */
export function zagrebWall(instant: Date | string | number): Wall | null {
  return wallIn(instant, ZAGREB);
}

const two = (n: number) => String(n).padStart(2, "0");

const HALVES: Readonly<Record<UiLocale, readonly [string, string]>> = {
  hr: ["prije podne", "poslije podne"],
  en: ["AM", "PM"],
};

function dateOf(wall: Wall, locale: UiLocale, shape: DateFormat = "d.month.yyyy"): string {
  if (shape === "yyyy-mm-dd") return `${wall.year}-${two(wall.month)}-${two(wall.day)}`;
  if (shape === "dd.mm.yyyy") return `${two(wall.day)}.${two(wall.month)}.${wall.year}${locale === "hr" ? "." : ""}`;
  const month = MONTHS[locale][wall.month - 1] ?? "";
  return locale === "hr" ? `${wall.day}. ${month} ${wall.year}.` : `${wall.day} ${month} ${wall.year}`;
}

function timeOf(wall: Wall, locale: UiLocale, clock: TimeFormat = "24h"): string {
  if (clock === "24h") return `${two(wall.hour)}:${two(wall.minute)}`;
  const hour = wall.hour % 12 === 0 ? 12 : wall.hour % 12;
  return `${hour}:${two(wall.minute)} ${HALVES[locale][wall.hour < 12 ? 0 : 1]}`;
}

/** "21. studenoga 2026." or "21 November 2026"; an empty string for an invalid instant. */
export function formatDate(instant: Date | string | number, locale: UiLocale, options: DateOptions = {}): string {
  const wall = wallIn(instant, options.timeZone);
  return wall === null ? "" : dateOf(wall, locale, options.dateFormat);
}

/** "14:05" in both languages (24-hour clock, Zagreb time) unless the options say otherwise. */
export function formatTime(instant: Date | string | number, options: DateOptions & { readonly locale?: UiLocale } = {}): string {
  const wall = wallIn(instant, options.timeZone);
  return wall === null ? "" : timeOf(wall, options.locale ?? "hr", options.timeFormat);
}

/** "21. studenoga 2026. u 14:05" or "21 November 2026 at 14:05". */
export function formatDateTime(instant: Date | string | number, locale: UiLocale, options: DateOptions = {}): string {
  const wall = wallIn(instant, options.timeZone);
  if (wall === null) return "";
  return `${dateOf(wall, locale, options.dateFormat)} ${locale === "hr" ? "u" : "at"} ${timeOf(wall, locale, options.timeFormat)}`;
}

/**
 * The first and the last day of the week an instant falls in, as wall dates in
 * the zone of the options: from Monday or from Sunday (`locale.week_start`).
 */
export function weekOf(instant: Date | string | number, weekStart: "monday" | "sunday", timeZone: string = ZAGREB): { readonly first: Date; readonly last: Date } | null {
  const wall = wallIn(instant, timeZone);
  if (wall === null) return null;
  // A wall date read back at UTC noon: the day arithmetic never meets a zone change.
  const noon = Date.UTC(wall.year, wall.month - 1, wall.day, 12);
  const weekday = new Date(noon).getUTCDay();
  const back = weekStart === "monday" ? (weekday + 6) % 7 : weekday;
  const first = new Date(noon - back * 86_400_000);
  return { first, last: new Date(first.getTime() + 6 * 86_400_000) };
}

/**
 * A number with the language's separators: 1234567.5 is "1.234.567,5" in
 * Croatian and "1,234,567.5" in English. `fractionDigits` fixes the digits
 * after the separator; without it they are kept as given, up to 6.
 */
export function formatNumber(value: number, locale: UiLocale, fractionDigits?: number): string {
  if (!Number.isFinite(value)) return "";
  const { group, decimal } = SEPARATORS[locale];
  const fixed = fractionDigits === undefined ? String(Number(value.toFixed(6))) : value.toFixed(fractionDigits);
  const negative = fixed.startsWith("-");
  const [whole = "0", fraction] = (negative ? fixed.slice(1) : fixed).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  const body = fraction === undefined || fraction === "" ? grouped : `${grouped}${decimal}${fraction}`;
  return negative && /[1-9]/.test(body) ? `-${body}` : body;
}
