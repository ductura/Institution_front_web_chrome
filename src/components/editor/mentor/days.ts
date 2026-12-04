// ED-CIJELI (prototype mentor2.js inDays): "danas" / "za N dan|dana" / "prije N dan|dana", by calendar day.
const DAY = 86_400_000;
const day = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / DAY);

export function inDaysText(iso: string, now: Date = new Date()): string {
  const n = day(new Date(iso)) - day(now);
  if (n === 0) return "danas";
  const a = Math.abs(n);
  const unit = a % 10 === 1 && a % 100 !== 11 ? "dan" : "dana";
  return `${n > 0 ? "za" : "prije"} ${a} ${unit}`;
}
