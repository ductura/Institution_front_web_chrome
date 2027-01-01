// The model of the submitted work's prototype (predaja/model.js and wordDiff from ui.js), over the data we read.

export type Anchor = { readonly block: string; readonly start: number; readonly end: number; readonly quote: string };
export type ReaderComment = {
  readonly id: string; readonly resolved: boolean; readonly body: string; readonly anchor: Anchor | null;
  /** „Nastavnik, 1. siječnja 2027. oko 06:20”, where the screen knows it. */
  readonly by?: string;
  /** The further passages the comment is about. */
  readonly also?: readonly Anchor[];
  readonly replies: readonly { readonly who: string; readonly text: string }[];
  /** The paragraph and the version the comment was written on, also when its passage is no longer there. */
  readonly origin?: { readonly block: string; readonly revision: number };
};
/** Every passage of a comment, its own first. */
export const placesOf = (c: ReaderComment): readonly Anchor[] => [...(c.anchor ? [c.anchor] : []), ...(c.also ?? [])];
/** A passage a role marks in the text; `key` is what its click carries. */
export type ReaderMark = { readonly anchor: Anchor; readonly key: string; readonly className: string };
export type ReaderVersion = {
  readonly revision: number; readonly at: string;
  /** Plain text by paragraph id, in reading order; null until it is read. */
  readonly text: ReadonlyMap<string, string> | null;
  readonly failed?: boolean;
};
export type ReaderData = {
  readonly title: string; readonly workType: string; readonly student: string; readonly teacher: string | null; readonly institution: string | null;
  readonly receiptId: string | null; readonly revision: number;
  /** Submitted versions, oldest first. */
  readonly versions: readonly ReaderVersion[];
  /** The chapters of the submitted version; an empty title is the text before the first heading. */
  readonly chapters: readonly { /** Its heading; none for the text before the first one. */ readonly id?: string; readonly title: string; readonly blocks: readonly string[] }[];
  /** Only the comments of this version that the reader may see. */
  readonly comments: readonly ReaderComment[];
  /** The paragraph the reader marked to go on from; null for none, left out until it is read. */
  readonly place?: string | null;
  readonly railLabel: string; readonly railTitle: string;
  /** What holds for as long as the work is read; it stands above the text and short messages do not replace it. */
  readonly notice?: string | null;
};

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ENTITIES[c]!);

export const words = (text: ReadonlyMap<string, string> | null | undefined) => [...(text?.values() ?? [])].reduce((n, t) => n + (t.match(/\S+/gu)?.length ?? 0), 0);

export function changed(a: ReadonlyMap<string, string>, b: ReadonlyMap<string, string>) {
  return [...new Set([...b.keys(), ...a.keys()])].filter((id) => (a.get(id) ?? "") !== (b.get(id) ?? ""));
}

export function quoted(block: string, t: string, start: number, end: number): Anchor | null {
  if (!t || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > t.length || start >= end || !t.slice(start, end).trim()) return null;
  return { block, start, end, quote: t.slice(start, end) };
}

const zone = { timeZone: "Europe/Zagreb" } as const;
const day = new Intl.DateTimeFormat("hr-HR", { ...zone, day: "numeric", month: "long", year: "numeric" });
const clock = new Intl.DateTimeFormat("hr-HR", { ...zone, hour: "2-digit", minute: "2-digit" });
const dayMonth = new Intl.DateTimeFormat("hr-HR", { ...zone, day: "numeric", month: "numeric" });
const shown = (at: string, write: (d: Date) => string) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : write(d); };
export const timeOf = (at: string) => shown(at, (d) => day.format(d) + " u " + clock.format(d));
export const shortDate = (at: string) => shown(at, (d) => dayMonth.format(d));

const plural = new Intl.PluralRules("hr");
const number = new Intl.NumberFormat("hr-HR");
/** "1 poglavlje", "3 poglavlja", "7 poglavlja". */
export function counted(n: number, one: string, few: string, other: string) {
  const form = plural.select(n);
  return number.format(n) + " " + (form === "one" ? one : form === "few" ? few : other);
}

/** Word by word, as in the prototype: `<del>` from the older text, `<ins>` from the newer one. */
export function wordDiff(a: string, b: string) {
  const s = a.match(/\S+/g) ?? [], t = b.match(/\S+/g) ?? [], m = s.length, n = t.length;
  const l = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) l[i]![j] = s[i] === t[j] ? l[i + 1]![j + 1]! + 1 : Math.max(l[i]![j + 1]!, l[i + 1]![j]!);
  const parts: { tag: string; words: string[] }[] = [];
  const add = (tag: string, word: string) => { const p = parts.at(-1); if (p?.tag === tag) p.words.push(word); else parts.push({ tag, words: [word] }); };
  let i = 0, j = 0;
  while (i < m || j < n) {
    if (i < m && j < n && s[i] === t[j]) { add("", s[i++]!); j++; }
    else if (i < m && (j === n || l[i + 1]![j]! >= l[i]![j + 1]!)) add("del", s[i++]!);
    else add("ins", t[j++]!);
  }
  return parts.map(({ tag, words: w }) => (tag ? `<${tag}>${esc(w.join(" "))}</${tag}>` : esc(w.join(" ")))).join(" ");
}

/** `wordDiff`, or the two texts whole when comparing them word by word would hold the page up. */
export const diffMarkup = (was: string, is: string) => (was.length * is.length > 3200000 ? "<del>" + esc(was) + "</del> <ins>" + esc(is) + "</ins>" : wordDiff(was, is));
