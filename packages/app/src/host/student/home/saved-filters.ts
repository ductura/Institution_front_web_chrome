import { useLayoutEffect, useMemo, useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { useReturnState } from "../../shared/return-state";
import { TASKS_KEY_PREFIX } from "./desk-extras";
import { layoutOf, readDefaults, resolveLayout, useDevice } from "./display-preferences";
import type { Options } from "./TaskViews";

export type Filter = Pick<Options, "deadline" | "course" | "type" | "instructor" | "range" | "date"> & { name: string; preferred?: boolean };
export const filterKey = (who: string) => TASKS_KEY_PREFIX + "filters:" + who;

export function readFilters(who: string): Filter[] {
  if (pagePerson() !== who) return [];
  try {
    const data: unknown = JSON.parse(localStorage.getItem(filterKey(who)) ?? "[]");
    if (Array.isArray(data)) return data.filter(item => item && [item.instructor ?? "", item.range ?? "", item.date ?? "", item.name, item.deadline, item.course, item.type]
      .every(v => typeof v === "string" && v.length <= 512)).slice(0, 20);
  } catch { /* Storage can be disabled. */ }
  return [];
}

// Keep the default on the entry itself so renames and deletions are single writes.
export function toggleDefault(list: Filter[], selected: Filter): Filter[] {
  return list.map(item => ({ ...item, preferred: item === selected && item.preferred !== true }));
}

export function applyFilter(value: Options, item: Filter): Options {
  const { course, type, deadline, instructor, range, date } = item;
  return { ...value, course, type, deadline, instructor: instructor ?? "", range: range ?? "", date: date ?? "" };
}

// A same-tab return restores even an explicit reset. A new visit reads the
// default only once, after the identity is known, never on a menu change.
export function useTaskDisplay(initial: Options) {
  const who = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  const target = useDevice();
  const start = useMemo(() => {
    const item = who && readFilters(who).find(entry => entry.preferred === true);
    const layout = who ? resolveLayout(readDefaults(who), target) : {};
    const value = { ...initial, ...layout };
    return { who, target, temporary: false, value: item ? applyFilter(value, item) : value };
  }, [who, initial, target]);
  const [visit, setVisit] = useReturnState("tasks:display", start);
  useLayoutEffect(() => {
    if (visit.who !== who) setVisit(start);
    else if (visit.target !== target) {
      // An explicit choice belongs to this visit, even when the viewport crosses
      // several breakpoints. Otherwise follow the current device default.
      const value = visit.temporary ? visit.value : { ...visit.value, ...layoutOf(start.value) };
      setVisit({ ...visit, target, value });
    }
  }, [who, visit, start, setVisit, target]);
  function apply(value: Options) {
    // ViewScope may have just saved or removed a default. Compare against
    // storage at commit time, never the default from the start of the visit.
    const saved = who ? { ...initial, ...resolveLayout(readDefaults(who), target) } : initial;
    const temporary = JSON.stringify(layoutOf(value)) !== JSON.stringify(layoutOf(saved));
    setVisit({ who, target, value, temporary });
  }
  return [visit.who === who ? visit.value : start.value, apply] as const;
}
