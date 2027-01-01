import type { Skica } from "./use-skice";
import { skicaText as t } from "./messages.hr";

/** True only for a document known to hold nothing: the preview leaves out tables and pictures, and those are not empty. */
export function isBlank(text: string | null): boolean {
  if (text === null || text === "") return true;
  const empty = (node: unknown): boolean => {
    if (typeof node !== "object" || node === null) return false;
    const { type, text: words, content } = node as { type?: unknown; text?: unknown; content?: unknown };
    if (type === "text") return typeof words === "string" && words.trim() === "";
    return ["doc", "paragraph", "heading", "hardBreak"].includes(String(type)) && (content === undefined || (Array.isArray(content) && content.every(empty)));
  };
  try {
    const doc: unknown = JSON.parse(text);
    return (doc as { type?: unknown } | null)?.type === "doc" && empty(doc);
  } catch { return false; }
}

const oneLine = (text: string) => text.replace(/\s+/gu, " ").trim();
const clip = (text: string, most: number) => {
  const letters = Array.from(text);
  return letters.length <= most ? text : letters.slice(0, most).join("").replace(/\s+\S*$/u, "").trimEnd() + "…";
};

/** What a list says of a skica: its own title or its first line, and then the beginning of the rest. */
export function describe(draft: Pick<Skica, "title" | "blocks" | "blank">): { title: string; excerpt: string } {
  const own = draft.title.trim();
  const first = draft.blocks.find((block) => block.kind === "h") ?? draft.blocks[0];
  const line = oneLine(first?.text ?? "");
  const title = own || clip(line, 72) || (draft.blank ? t.blank : t.untitled);
  if (draft.blank) return { title, excerpt: own === "" ? "" : t.blank };
  const rest = draft.blocks.filter((block) => block !== first || (own !== "" && line !== title)).slice(0, 3);
  return { title, excerpt: clip(oneLine(rest.map((block) => block.text).join(" ")), 135) };
}

const relative = new Intl.RelativeTimeFormat("hr", { numeric: "auto" });
const zagreb = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zagreb", year: "numeric", month: "2-digit", day: "2-digit" });
const clock = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** When it was last written, as a person says it: "prije 5 minuta", "danas u 14:25", "jučer u 14:25". */
export function lastWritten(at: number, now: number): string {
  if (!Number.isFinite(at)) return "";
  const seconds = (now - at) / 1000;
  if (Math.abs(seconds) < 60) return t.justNow;
  const days = Math.round((Date.parse(zagreb.format(at)) - Date.parse(zagreb.format(now))) / 86_400_000);
  if (days === 0 && Math.abs(seconds) < 3600) return relative.format(Math.trunc(-seconds / 60), "minute");
  return `${days === 0 ? "danas" : relative.format(days, "day")} u ${clock.format(at)}`;
}
