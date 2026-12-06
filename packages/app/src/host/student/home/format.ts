import { formatDate, formatDateTime } from "@ductura/ui";

/** A moment as the shared format writes it (Figma S-02, VIZ-LJUSKA point 7): "30. studenoga 2026. u 23:59", Zagreb time whatever zone runs the code. */
export function protoDateTime(iso: string): string {
  // An unreadable instant is left out, never shown as the raw ISO text (DIZ S-02 A6).
  return formatDateTime(iso, "hr");
}

/** Today as the hero shows it in the shared format: "5. studenoga 2026." */
export function protoToday(at: Date): string {
  return formatDate(at, "hr");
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
