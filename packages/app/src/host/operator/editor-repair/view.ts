import { editorRepairMessages as t } from "./messages.hr";
import type { Faculty } from "./read";

const clock = new Intl.DateTimeFormat("hr-HR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Zagreb" });

export function when(iso: string | null): string {
  return iso === null ? t.never : clock.format(new Date(iso));
}

export type Row = { id: string; faculty: string; state: string; changedAt: string; enabled: boolean };

/** Faculties as rows, by name; a faculty without a stored choice is off (the server sends enabled=false). */
export function rows(faculties: readonly Faculty[]): Row[] {
  return [...faculties]
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "hr"))
    .map((f) => ({ id: f.slug, faculty: f.displayName, state: f.enabled ? t.states.on : t.states.off, changedAt: when(f.changedAt), enabled: f.enabled }));
}

/** A confirmed change on one faculty, kept in the shown list until the read after it answers. */
export function applyChoice(faculties: readonly Faculty[], slug: string, enabled: boolean, nowIso: string): Faculty[] {
  return faculties.map((f) => (f.slug === slug ? { ...f, enabled, changedAt: nowIso } : f));
}
