"use client";

// POST-WEB-ZADANI-PRIKAZI-LOGIKA: the person's default views (Daniel 12. 12. 2026, settings and sounds).
// One hook over usePersonalSetting for the five keys of the catalogue. The server's value wins once signed in;
// a value the interface does not know (or one outside the bound) never reaches a page: it gets the default.
import { usePersonalSetting, type PersonalSettingView } from "../personal/use-personal-setting";
import type { PersonalStore } from "../personal/store";
import { effectiveStartPage, START_PAGE_DEFAULT, START_PAGE_KEY, startPagesFor, type StartPage } from "../../shell/start-page";
import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";

export const WORKS_SORTS = ["rok", "izmjena", "naziv"] as const;
export type WorksSort = (typeof WORKS_SORTS)[number];
export const CALENDAR_VIEWS = ["tjedan", "mjesec", "popis"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export const PAGE_SIZE = { key: "view.page_size", fallback: 25, min: 10, max: 100 } as const;
export const WORKS_SORT_KEY = "view.works_sort";
export const CALENDAR_KEY = "view.calendar";
export const SHOW_COMPLETED_KEY = "view.show_completed";

function oneOf<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
  return typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Rows per list: a whole number inside the catalogue's range and the institution's bound, else the default. */
export function effectivePageSize(value: unknown, bound: { min?: number; max?: number } | null = null): number {
  const min = Math.max(PAGE_SIZE.min, bound?.min ?? PAGE_SIZE.min);
  const max = Math.min(PAGE_SIZE.max, bound?.max ?? PAGE_SIZE.max);
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    return Math.min(Math.max(PAGE_SIZE.fallback, min), max);
  }
  return value;
}

export type ViewDefaults = {
  /** The role's own choices only; a saved page the role cannot open is shown as the home. */
  readonly startPage: PersonalSettingView<string> & { readonly effective: StartPage; readonly offered: readonly StartPage[] };
  readonly pageSize: PersonalSettingView<number> & { readonly effective: number };
  readonly worksSort: PersonalSettingView<string> & { readonly effective: WorksSort };
  readonly calendar: PersonalSettingView<string> & { readonly effective: CalendarView };
  readonly showCompleted: PersonalSettingView<boolean>;
};

export function useViewDefaults(role: ShellRole | null, store?: PersonalStore): ViewDefaults {
  const start = usePersonalSetting(START_PAGE_KEY, START_PAGE_DEFAULT, store);
  const size = usePersonalSetting(PAGE_SIZE.key, PAGE_SIZE.fallback, store);
  const sort = usePersonalSetting(WORKS_SORT_KEY, "rok", store);
  const calendar = usePersonalSetting(CALENDAR_KEY, "tjedan", store);
  const showCompleted = usePersonalSetting(SHOW_COMPLETED_KEY, true, store);
  const bound = size.setting?.bound !== null && size.setting?.bound !== undefined && !("locked" in size.setting.bound) ? size.setting.bound : null;
  return {
    startPage: { ...start, effective: effectiveStartPage(start.value, role), offered: startPagesFor(role) },
    pageSize: { ...size, effective: effectivePageSize(size.value, bound) },
    worksSort: { ...sort, effective: oneOf(WORKS_SORTS, sort.value, "rok") },
    calendar: { ...calendar, effective: oneOf(CALENDAR_VIEWS, calendar.value, "tjedan") },
    showCompleted,
  };
}
