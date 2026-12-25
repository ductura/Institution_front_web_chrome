import { searchMatcher } from "@ductura/ui";
import type { TaskRow } from "./model";

// VIZ-MOJI-ZADACI: the logic of the glass list of the home, over the rows the home already builds.

/** The colour of a course: FNV-1a of its name, one of six muted hues, the same course always the same hue. */
export const COURSE_SLOTS = 6;

export function courseSlot(name: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i += 1) {
    hash ^= name.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % COURSE_SLOTS;
}

/** The hue of each course on one page: its own one, or the next free one while another course already has it. */
export function courseSlots(names: Iterable<string>): ReadonlyMap<string, number> {
  const slots = new Map<string, number>();
  const taken = new Set<number>();
  for (const name of names) {
    if (slots.has(name)) continue;
    let slot = courseSlot(name);
    if (taken.size < COURSE_SLOTS) while (taken.has(slot)) slot = (slot + 1) % COURSE_SLOTS;
    slots.set(name, slot);
    taken.add(slot);
  }
  return slots;
}

/** Search across title, course and kind, regardless of word order. */
export function taskMatcher(query: string) {
  const match = searchMatcher(query);
  return (row: Pick<TaskRow, "title" | "course" | "typeLabel">) =>
    match(`${row.title} ${row.course} ${row.typeLabel}`);
}

/** DIZ-ROK-PROSAO: "Rok prošao": not submitted and the deadline has passed. A deadline that does not parse has not. */
export function isLate(row: Pick<TaskRow, "kind" | "dueAt" | "unknown">, now: number): boolean {
  // DIZ-ZADACI-STATUS: a work whose state is not known may well be submitted, so it is not called late.
  if (row.kind === "predano" || row.unknown === true) return false;
  const due = Date.parse(row.dueAt);
  return !Number.isNaN(due) && due < now;
}
