"use client";

// POST-WEB-ZADANI-PRIKAZI-LOGIKA: the person's default views (Daniel 12. 12. 2026, settings and sounds).
// One hook over usePersonalSetting for the keys of the catalogue some page reads. The server's value wins once signed in;
// a value the interface does not know never reaches a page: it gets the default.
// `view.page_size` stays in the server's catalogue, but no list reads it, so the profile does not offer it.
import { usePersonalSetting, type PersonalSettingView } from "../personal/use-personal-setting";
import type { PersonalStore } from "../personal/store";
import { effectiveStartPage, START_PAGE_DEFAULT, START_PAGE_KEY, startPagesFor, type StartPage } from "../../shell/start-page";
import type { ShellRole } from "../../../../../../src/components/shell/nav.ts";

export const WORKS_SORTS = ["rok", "izmjena", "naziv"] as const;
export type WorksSort = (typeof WORKS_SORTS)[number];
export const CALENDAR_VIEWS = ["tjedan", "mjesec", "popis"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export const WORKS_SORT_KEY = "view.works_sort";
export const CALENDAR_KEY = "view.calendar";
export const SHOW_COMPLETED_KEY = "view.show_completed";

function oneOf<T extends string>(list: readonly T[], value: unknown, fallback: T): T {
  return typeof value === "string" && (list as readonly string[]).includes(value) ? (value as T) : fallback;
}

export type ViewDefaults = {
  /** The role's own choices only; a saved page the role cannot open is shown as the home. */
  readonly startPage: PersonalSettingView<string> & { readonly effective: StartPage; readonly offered: readonly StartPage[] };
  readonly worksSort: PersonalSettingView<string> & { readonly effective: WorksSort };
  readonly calendar: PersonalSettingView<string> & { readonly effective: CalendarView };
  readonly showCompleted: PersonalSettingView<boolean>;
};

export function useViewDefaults(role: ShellRole | null, store?: PersonalStore): ViewDefaults {
  const start = usePersonalSetting(START_PAGE_KEY, START_PAGE_DEFAULT, store);
  const sort = usePersonalSetting(WORKS_SORT_KEY, "rok", store);
  const calendar = usePersonalSetting(CALENDAR_KEY, "tjedan", store);
  const showCompleted = usePersonalSetting(SHOW_COMPLETED_KEY, true, store);
  return {
    startPage: { ...start, effective: effectiveStartPage(start.value, role), offered: startPagesFor(role) },
    worksSort: { ...sort, effective: oneOf(WORKS_SORTS, sort.value, "rok") },
    calendar: { ...calendar, effective: oneOf(CALENDAR_VIEWS, calendar.value, "tjedan") },
    showCompleted,
  };
}
