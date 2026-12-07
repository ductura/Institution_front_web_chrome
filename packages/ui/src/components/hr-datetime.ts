import { formatHrDate, parseHrDate } from "./date-picker/date-logic";

/** A day typed or pasted in the ISO form the native field used ("2026-11-05"); real dates only. */
const parseIsoDay = (text: string): string | null => {
  const m = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(text);
  return m === null ? null : formatHrDate(`${m[1]}-${m[2]}-${m[3]}`) === "" ? null : `${m[1]}-${m[2]}-${m[3]}`;
};
const parseDay = (text: string): string | null => parseHrDate(text) ?? parseIsoDay(text);

export type DateTimeKind = "date" | "time" | "datetime-local";

const pad = (n: number) => String(n).padStart(2, "0");

export const parseTime = (text: string): string | null => {
  const m = /^\s*(\d{1,2})[:.](\d{2})\s*$/.exec(text);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
  return `${pad(Number(m[1]))}:${m[2]}`;
};

/** ISO value of the native input ("2026-11-05", "14:30", "2026-11-05T14:30") to what people read and type: "5. 11. 2026.", "14:30", "5. 11. 2026. 14:30". */
export function formatHrValue(kind: DateTimeKind, iso: string): string {
  if (iso === "") return "";
  if (kind === "date") return formatHrDate(iso);
  if (kind === "time") return /^\d{2}:\d{2}/.test(iso) ? iso.slice(0, 5) : "";
  const [day, time] = iso.split("T");
  const date = formatHrDate(day ?? "");
  return date === "" || !/^\d{2}:\d{2}/.test(time ?? "") ? "" : `${date} ${time!.slice(0, 5)}`;
}

/** Typed text to the ISO value the form sends; "" for empty text, null when the text is not a real date or time (24 h, no AM/PM). */
export function parseHrValue(kind: DateTimeKind, text: string): string | null {
  if (text.trim() === "") return "";
  if (kind === "date") return parseDay(text);
  if (kind === "time") return parseTime(text);
  const m = /^\s*(.+?)[\s,]+(\d{1,2}[:.]\d{2})\s*$/.exec(text);
  if (!m) return null;
  const date = parseDay(m[1]!.replace(/,$/, ""));
  const time = parseTime(m[2]!);
  return date === null || time === null ? null : `${date}T${time}`;
}

