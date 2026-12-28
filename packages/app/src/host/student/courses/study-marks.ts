"use client";

// STE-RAD-1, STE-KOL-2: the student's own tags of a work, star and colour of a course. The contract has no route for
// them, so they live in this browser. The key is one of the person's own notes in src/client/device-forget.ts
// (PERSONAL_NOTES): put aside at sign-out and brought back only to the same person.
import { useCallback, useSyncExternalStore } from "react";

export const STUDY_MARKS_KEY = "ductura.study-marks.v1";
export const MAX_TAG_LENGTH = 30;
export const MAX_TAGS = 8;
/** The course colours of the student's pages (look.module.css, data-slot 0 to 5). */
export const COLOR_SLOTS = [0, 1, 2, 3, 4, 5] as const;

export type StudyMarks = {
  readonly tags: Readonly<Record<string, readonly string[]>>;
  readonly stars: readonly string[];
  readonly colors: Readonly<Record<string, number>>;
};
export const NO_MARKS: StudyMarks = { tags: {}, stars: [], colors: {} };

const record = (value: unknown): [string, unknown][] => (typeof value === "object" && value !== null && !Array.isArray(value) ? Object.entries(value) : []);
const cleanTag = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, MAX_TAG_LENGTH);

/** Anything that is not the shape this file writes is dropped, entry by entry. */
export function parseMarks(raw: string | null): StudyMarks {
  let value: Record<string, unknown>;
  try { value = Object.fromEntries(record(JSON.parse(raw ?? "null"))); } catch { return NO_MARKS; }
  const tags: Record<string, string[]> = {};
  for (const [id, list] of record(value.tags)) {
    if (!Array.isArray(list)) continue;
    const kept = [...new Set(list.filter((one): one is string => typeof one === "string").map(cleanTag).filter(Boolean))].slice(0, MAX_TAGS);
    if (kept.length > 0) tags[id] = kept;
  }
  const stars = Array.isArray(value.stars) ? value.stars.filter((one): one is string => typeof one === "string") : [];
  const colors: Record<string, number> = {};
  for (const [id, slot] of record(value.colors)) if ((COLOR_SLOTS as readonly unknown[]).includes(slot)) colors[id] = slot as number;
  return { tags, stars, colors };
}

const listeners = new Set<() => void>();
/** The marks of this visit when the store refuses them. */
let unsaved: string | null = null;
let last: { raw: string | null; marks: StudyMarks } = { raw: null, marks: NO_MARKS };

function snapshot(): StudyMarks {
  let raw = unsaved;
  if (raw === null) try { raw = window.localStorage.getItem(STUDY_MARKS_KEY); } catch { /* nothing kept */ }
  if (raw !== last.raw) last = { raw, marks: parseMarks(raw) };
  return last.marks;
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("storage", notify);
  return () => { listeners.delete(notify); window.removeEventListener("storage", notify); };
}

export function saveMarks(change: (marks: StudyMarks) => StudyMarks): void {
  const value = JSON.stringify(change(snapshot()));
  try { window.localStorage.setItem(STUDY_MARKS_KEY, value); unsaved = null; } catch { unsaved = value; }
  listeners.forEach((notify) => notify());
}

export const addTag = (workId: string, tag: string) => saveMarks((m) => {
  const clean = cleanTag(tag);
  const list = m.tags[workId] ?? [];
  if (clean === "" || list.length >= MAX_TAGS || list.some((one) => one.toLocaleLowerCase("hr") === clean.toLocaleLowerCase("hr"))) return m;
  return { ...m, tags: { ...m.tags, [workId]: [...list, clean] } };
});
export const removeTag = (workId: string, tag: string) => saveMarks((m) => ({ ...m, tags: { ...m.tags, [workId]: (m.tags[workId] ?? []).filter((one) => one !== tag) } }));
export const toggleStar = (courseId: string) => saveMarks((m) => ({ ...m, stars: m.stars.includes(courseId) ? m.stars.filter((id) => id !== courseId) : [...m.stars, courseId] }));
export const setColor = (courseId: string, slot: number | null) => saveMarks((m) => {
  const { [courseId]: _old, ...colors } = m.colors;
  return { ...m, colors: slot === null ? colors : { ...colors, [courseId]: slot } };
});

export function useStudyMarks(): StudyMarks {
  return useSyncExternalStore(subscribe, snapshot, useCallback(() => NO_MARKS, []));
}

/** The course colours by name, the student's own over the given ones. */
export function ownColors(slots: ReadonlyMap<string, number>, courses: readonly { readonly id: string; readonly name: string }[], marks: StudyMarks): ReadonlyMap<string, number> {
  const own = new Map(slots);
  for (const course of courses) {
    const slot = marks.colors[course.id];
    if (slot !== undefined) own.set(course.name, slot);
  }
  return own;
}
