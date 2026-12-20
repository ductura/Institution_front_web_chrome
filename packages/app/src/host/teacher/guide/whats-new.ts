// NTE-UPU-1: "Što je novo" in the teacher's guide. A short, dated list of what changed in the guide; the device
// remembers the date of the newest entry the teacher has seen, so the guide can mark what is new since then.
// Device only, like the student's "since the last session" (editor/assist/since-last.ts); nothing goes to the server.
import type { Guide } from "../../help/guide";
import { guideAnchor } from "./search";

export type NewEntry = {
  /** ISO date (YYYY-MM-DD) the change reached the guide. */
  readonly since: string;
  readonly groupId: string;
  readonly sectionId: string;
  readonly text: string;
};

export type WhatsNewStorage = Pick<Storage, "getItem" | "setItem">;

export const WHATS_NEW_KEY = "ductura.nastavnik.guide.seen";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

/** Null when nothing usable was kept (first visit or a broken store). */
export function parseSeenDate(raw: string | null | undefined): string | null {
  return isIsoDate(raw) ? raw : null;
}

export function loadSeenDate(storage: WhatsNewStorage | null): string | null {
  try { return parseSeenDate(storage?.getItem(WHATS_NEW_KEY)); } catch { return null; }
}

/** The date of the newest entry, or null for an empty list. */
export function newestDate(entries: readonly NewEntry[]): string | null {
  return entries.reduce<string | null>((max, e) => (max === null || e.since > max ? e.since : max), null);
}

/** Remembers that the teacher has seen everything up to the newest entry; false when it could not be kept. */
export function saveSeenDate(storage: WhatsNewStorage | null, entries: readonly NewEntry[]): boolean {
  const newest = newestDate(entries);
  if (storage === null || newest === null) return false;
  try { storage.setItem(WHATS_NEW_KEY, newest); return true; } catch { return false; }
}

/**
 * The entries newer than the last seen date, newest first (same date: listed order). Without a seen date (first visit)
 * every entry is new, so the first visit shows the whole list once.
 */
export function whatsNewSince(entries: readonly NewEntry[], seen: string | null): readonly NewEntry[] {
  return entries
    .map((entry, order) => ({ entry, order }))
    .filter(({ entry }) => seen === null || entry.since > seen)
    .sort((a, b) => (a.entry.since < b.entry.since ? 1 : a.entry.since > b.entry.since ? -1 : a.order - b.order))
    .map(({ entry }) => entry);
}

/** The anchor of the section an entry points to; null when the guide has no such section (the page then drops the link). */
export function entryAnchor(guide: Guide, entry: NewEntry): string | null {
  const found = guide.groups.some((g) => g.id === entry.groupId && g.sections.some((s) => s.id === entry.sectionId));
  return found ? guideAnchor(entry.groupId, entry.sectionId) : null;
}
