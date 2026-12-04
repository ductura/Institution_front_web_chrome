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
