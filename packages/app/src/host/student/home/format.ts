import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";

/** A moment as the shared format writes it (Figma S-02, VIZ-LJUSKA point 7): "30. studenoga 2026. u 23:59", Zagreb time whatever zone runs the code. */
export function protoDateTime(iso: string, stamp: Stamp = DEFAULT_STAMP): string {
  // An unreadable instant is left out, never shown as the raw ISO text (DIZ S-02 A6).
  return stamp.dateTime(iso);
}

/** Today as the hero shows it in the shared format: "5. studenoga 2026." */
export function protoToday(at: Date, stamp: Stamp = DEFAULT_STAMP): string {
  return stamp.date(at);
}
const zagrebShort = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

function shortParts(iso: string): Record<string, string> | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const out: Record<string, string> = {};
  for (const part of zagrebShort.formatToParts(at)) out[part.type] = part.value;
  // The day and month carry no leading zero, whatever the engine does beside a two-digit hour.
  out.day = String(Number(out.day));
  out.month = String(Number(out.month));
  return out;
}

/** The short day of a deadline in Zagreb time: "5. 12."; nothing for an unreadable instant. */
export function shortDate(iso: string): string {
  const p = shortParts(iso);
  return p === null ? "" : `${p.day}. ${p.month}.`;
}

/** The short deadline in Zagreb time: "5. 12. u 14:25"; nothing for an unreadable instant. */
export function shortDateTime(iso: string): string {
  const p = shortParts(iso);
  return p === null ? "" : `${p.day}. ${p.month}. u ${p.hour}:${p.minute}`;
}

/** The day and the month (1 to 12) of a deadline in Zagreb time, for its calendar leaf; nothing for an unreadable instant. */
export function leafDate(iso: string): { day: string; month: number } | null {
  const p = shortParts(iso);
  return p === null ? null : { day: p.day ?? "", month: Number(p.month) };
}

const zagrebDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" });

/** The Zagreb calendar day of an instant as a day number, so two instants subtract to whole days. */
function dayNumber(at: number): number {
  const [y, m, d] = zagrebDay.format(at).split("-").map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1) / 86_400_000;
}

/** Croatian weekdays as a deadline says them ("u petak", "u srijedu"), Sunday first like `getUTCDay`. */
const WEEKDAY_ACC = ["nedjelju", "ponedjeljak", "utorak", "srijedu", "četvrtak", "petak", "subotu"] as const;

/**
 * Daniel 4. 12. (2): a deadline as a person says it, in Zagreb time: "danas u 13:18", "sutra u 13:18",
 * "u petak u 13:18" within the week, else the short date "16. 12. u 23:59". A passed deadline keeps the
 * short date; an unreadable one is nothing.
 */
export function relativeDateTime(iso: string, now: number): string {
  const at = Date.parse(iso);
  const p = shortParts(iso);
  if (p === null || !Number.isFinite(at)) return "";
  const time = `${p.hour}:${p.minute}`;
  const days = dayNumber(at) - dayNumber(now);
  if (at < now || days > 6) return shortDateTime(iso);
  if (days === 0) return `danas u ${time}`;
  if (days === 1) return `sutra u ${time}`;
  return `u ${WEEKDAY_ACC[new Date(dayNumber(at) * 86_400_000).getUTCDay()]} u ${time}`;
}

const WEEKDAY_SHORT = ["Ned", "Pon", "Uto", "Sri", "Čet", "Pet", "Sub"] as const;
const WEEKDAY_FULL = ["Nedjelja", "Ponedjeljak", "Utorak", "Srijeda", "Četvrtak", "Petak", "Subota"] as const;

/** DIZ-ZADACI-SREDINA (DAN-1623): today under the title with its weekday, in Zagreb time: "Nedjelja, 13. prosinca 2026.". */
export function todayLine(now: number): string {
  return `${WEEKDAY_FULL[new Date(dayNumber(now) * 86_400_000).getUTCDay()] ?? ""}, ${protoToday(new Date(now))}`;
}
const MONTH_GEN = ["siječnja", "veljače", "ožujka", "travnja", "svibnja", "lipnja", "srpnja", "kolovoza", "rujna", "listopada", "studenoga", "prosinca"] as const;

/**
 * DIZ-ZADACI-SREDINA: a row's deadline as its clock and the day beside it, in Zagreb time: "Danas", "Sutra",
 * the short weekday within the week, else the short date; a passed deadline says "Prošao". Nothing when unreadable.
 */
export function rowClock(iso: string, now: number): { time: string; day: string } | null {
  const at = Date.parse(iso);
  const p = shortParts(iso);
  if (p === null || !Number.isFinite(at)) return null;
  const time = `${p.hour}:${p.minute}`;
  const days = dayNumber(at) - dayNumber(now);
  const day = at < now ? "Prošao" : days === 0 ? "Danas" : days === 1 ? "Sutra" : days <= 6
    ? WEEKDAY_SHORT[new Date(dayNumber(at) * 86_400_000).getUTCDay()] ?? ""
    : `${p.day}. ${p.month}.`;
  return { time, day };
}

/** "1.240": a count as Croatian writes it. */
export function wholeNumber(n: number): string {
  return n.toLocaleString("hr-HR");
}

/** A past moment as a person says it, in Zagreb time: "danas u 9:05", "jučer u 21:14", else "27. 10. u 14:02". */
export function pastDateTime(iso: string, now: number): string {
  const p = shortParts(iso);
  if (p === null) return "";
  const days = dayNumber(now) - dayNumber(Date.parse(iso));
  return days === 0 ? `danas u ${p.hour}:${p.minute}` : days === 1 ? `jučer u ${p.hour}:${p.minute}` : shortDateTime(iso);
}

/** The weekday of a deadline in Zagreb time, short ("ned") for the list and in full ("nedjelja") for the task. */
export function weekdayOf(iso: string): { short: string; full: string } | null {
  const at = Date.parse(iso);
  if (!Number.isFinite(at)) return null;
  const day = new Date(dayNumber(at) * 86_400_000).getUTCDay();
  return { short: WEEKDAY_SHORT[day]!.toLowerCase(), full: WEEKDAY_FULL[day]!.toLowerCase() };
}
