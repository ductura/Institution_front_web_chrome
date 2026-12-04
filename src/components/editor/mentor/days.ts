// ED-CIJELI (prototype mentor2.js inDays): "danas" / "za N dan|dana" / "prije N dan|dana", by calendar day.
import { zagrebWall } from "../../../lib/i18n/zagreb";

// Calendar days in Europe/Zagreb, the zone the deadline itself is shown in, not the browser's.
const day = (d: Date) => { const w = zagrebWall(d.getTime()); return Math.floor(Date.UTC(w.year, w.month - 1, w.day) / 86_400_000); };

export function inDaysText(iso: string, now: Date = new Date()): string {
  const n = day(new Date(iso)) - day(now);
  if (n === 0) return "danas";
  const a = Math.abs(n);
  const unit = a % 10 === 1 && a % 100 !== 11 ? "dan" : "dana";
  return `${n > 0 ? "za" : "prije"} ${a} ${unit}`;
}
