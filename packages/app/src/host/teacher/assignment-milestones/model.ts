// Pure rules of the teacher's milestones on one assignment (FUN-PLANER-WEB-ZADATAK meduroci-uredivanje-nastavnik).
// They check what the contract checks: at most 20 stages, title 1..200, description up to 2000, deadlines that never
// go back, each inside the assignment's opening and deadline. No network call here.
import { zagrebInstant, zagrebWall } from "@/lib/i18n/zagreb";

export const MAX_MILESTONES = 20;
export const MAX_TITLE = 200;
export const MAX_DESCRIPTION = 2000;

export type Milestone = {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly dueAt: string;
};

/** One line of the list being edited; a line that is new has no id yet. */
export type Draft = {
  readonly key: string;
  readonly id: string | null;
  readonly title: string;
  readonly description: string;
  /** "gggg-mm-dd" in Zagreb; "" until chosen. */
  readonly day: string;
  /** The instant the server gave, kept while the day is not changed so an untouched line is sent as it was. */
  readonly dueAt: string | null;
};

export type Window = { readonly opensAt: string; readonly dueAt: string };
export type DraftError = "noTitle" | "titleLong" | "descriptionLong" | "noDay" | "beforeOpen" | "afterDue" | "backwards";
export type ListError = "tooMany";
export type Checked =
  | { readonly ok: true; readonly body: { id?: string; title: string; description: string; dueAt: string }[] }
  | { readonly ok: false; readonly list?: ListError; readonly lines: ReadonlyMap<string, DraftError> };

const pad = (n: number): string => String(n).padStart(2, "0");

export function dayOf(iso: string): string {
  const epoch = Date.parse(iso);
  if (Number.isNaN(epoch)) return "";
  const w = zagrebWall(epoch);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
}

/** "d. M. gggg." of an instant, "" when it is not one. */
export function dueText(iso: string): string {
  const epoch = Date.parse(iso);
  if (Number.isNaN(epoch)) return "";
  const w = zagrebWall(epoch);
  return `${w.day}. ${w.month}. ${w.year}.`;
}

export function draftsOf(milestones: readonly Milestone[]): Draft[] {
  return milestones.map((m) => ({ key: m.id, id: m.id, title: m.title, description: m.description, day: dayOf(m.dueAt), dueAt: m.dueAt }));
}

/** The instant of a draft: the one the server gave while the day is unchanged, else the end of that Zagreb day, never after the assignment's deadline. */
export function instantOf(d: Draft, window: Window): string | null {
  if (d.day === "") return null;
  if (d.dueAt !== null && dayOf(d.dueAt) === d.day) return d.dueAt;
  const end = zagrebInstant(`${d.day}T23:59`);
  if (end === null) return null;
  return d.day === dayOf(window.dueAt) && Date.parse(end) > Date.parse(window.dueAt) ? window.dueAt : end;
}

export function checkLine(d: Draft, window: Window, previous: number | null): { error: DraftError | null; at: number | null } {
  if (d.title.trim() === "") return { error: "noTitle", at: null };
  if (d.title.trim().length > MAX_TITLE) return { error: "titleLong", at: null };
  if (d.description.length > MAX_DESCRIPTION) return { error: "descriptionLong", at: null };
  const instant = instantOf(d, window);
  if (instant === null) return { error: "noDay", at: null };
  const at = Date.parse(instant);
  if (at < Date.parse(window.opensAt)) return { error: "beforeOpen", at };
  if (at > Date.parse(window.dueAt)) return { error: "afterDue", at };
  if (previous !== null && at < previous) return { error: "backwards", at };
  return { error: null, at };
}

/** Checks the whole list the way the server will; the first fault of each line is reported, in list order. */
export function checkList(drafts: readonly Draft[], window: Window): Checked {
  const lines = new Map<string, DraftError>();
  const body: { id?: string; title: string; description: string; dueAt: string }[] = [];
  let previous: number | null = null;
  for (const d of drafts) {
    const { error, at } = checkLine(d, window, previous);
    if (error !== null) lines.set(d.key, error);
    if (at !== null) previous = at;
    const instant = instantOf(d, window);
    if (error === null && instant !== null) body.push({ ...(d.id === null ? {} : { id: d.id }), title: d.title.trim(), description: d.description, dueAt: instant });
  }
  const tooMany = drafts.length > MAX_MILESTONES;
  if (lines.size > 0 || tooMany) return { ok: false, ...(tooMany ? { list: "tooMany" as const } : {}), lines };
  return { ok: true, body };
}

export function move<T>(list: readonly T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= list.length) return [...list];
  const next = [...list];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}

/** Same lines, in the same order, with the same text and day: nothing to save. */
export function sameList(a: readonly Draft[], b: readonly Draft[]): boolean {
  return a.length === b.length && a.every((d, i) => {
    const o = b[i]!;
    return d.id === o.id && d.title === o.title && d.description === o.description && d.day === o.day;
  });
}
