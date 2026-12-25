// The list on "Moji radovi": which works a view holds, their order and the headings they stand under.
import { hrCount, type ListSort } from "@ductura/ui";
import { filterWorks, type WorkItem, type WorksFilter } from "../read/works-view.ts";
import type { TaskRow } from "../home/model";
import { coursesText as t } from "./messages.hr";
import { effectiveDue, matchesState, yearLabel, type RowKind, type StateFilter } from "./model";
import { worksText as w } from "./WorksPage.messages.hr";

/** One work: what the filters ask about it and the row the sheet and the panel are drawn from. */
export type Work = { readonly id: string; readonly item: WorkItem; readonly row: TaskRow; readonly kind: RowKind; readonly late: boolean };

export const WORK_SORTS: readonly ListSort[] = ["rok", "naziv"];
export const GROUP_MODES = ["state", "year", "course", "flat"] as const;
export type GroupMode = (typeof GROUP_MODES)[number];

const dueTime = (item: WorkItem) => {
  const time = Date.parse(effectiveDue(item.dueAt, item.extendedDueAt));
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
};

/** DIZ-POPISI-KONTROLE: the works in the chosen order (the extended deadline counts), without submitted ones when hidden. */
export function arrangeWorks<T extends Pick<Work, "item" | "kind">>(list: readonly T[], order: ListSort, completed: boolean): T[] {
  const kept = completed ? [...list] : list.filter((work) => work.kind !== "submitted");
  if (order === "naziv") return kept.sort((a, b) => a.item.title.localeCompare(b.item.title, "hr"));
  return kept.sort((a, b) => {
    const [x, y] = [dueTime(a.item), dueTime(b.item)];
    return x === y ? 0 : x < y ? -1 : 1;
  });
}

const STATES = ["zapredati", "prosao", "obavijest", "predano"] as const;
const stateOf = ({ kind, late }: Work): (typeof STATES)[number] =>
  late ? "prosao" : kind === "submitted" ? "predano" : kind === "notice" ? "obavijest" : "zapredati";

/** The headings of the list. By state, only the newest year is split up; the works of each earlier year stand together. */
export function groupWorks(works: readonly Work[], mode: GroupMode): { heading: string | null; items: Work[] }[] {
  const years = [...new Set(works.map((work) => work.item.academicYear))].sort().reverse();
  const yearHeading = (year: string) => (year === "" ? w.noYear : w.yearHeading.replace("{year}", yearLabel(year)));
  const of = (heading: string | null, has: (work: Work) => boolean) => ({ heading, items: works.filter(has) });
  const byYear = (list: readonly string[]) => list.map((year) => of(yearHeading(year), (work) => work.item.academicYear === year));
  const groups = mode === "flat" ? [of(null, () => true)]
    : mode === "course" ? [...new Set(works.map((work) => work.item.courseName))].map((name) => of(name, (work) => work.item.courseName === name))
      : mode === "year" ? byYear(years)
        : [...STATES.map((state) => of(t.filterStates[state], (work) => work.item.academicYear === years[0] && stateOf(work) === state)), ...byYear(years.slice(1))];
  return groups.filter((group) => group.items.length > 0);
}

export type Picked = WorksFilter & { readonly state: StateFilter };

export const inState = (works: readonly Work[], state: StateFilter) => works.filter((work) => matchesState(work.kind, state, work.late));

export function inFilter(works: readonly Work[], filter: WorksFilter): Work[] {
  const kept = new Set(filterWorks(works.map((work) => work.item), filter).map((item) => item.assignmentId));
  return works.filter((work) => kept.has(work.id));
}

/** Nothing matches: the one change that finds a work and keeps the rest of what the student asked for. */
export function recoverWorks(works: readonly Work[], { q, year, state }: Picked): { change: Partial<Picked>; label: string } | null {
  const count = (list: readonly Work[]) => hrCount(list.length, t.workForms);
  const inYear = inFilter(works, { q, year });
  if (state !== "sve" && inYear.length > 0 && (q.trim() !== "" || year !== "")) return { change: { state: "sve" }, label: w.allStates.replace("{n}", count(inYear)) };
  if (year === "" || (q.trim() === "" && state === "sve")) return null;
  const acrossYears = inState(inFilter(works, { q, year: "" }), state);
  return acrossYears.length === 0 ? null : { change: { year: "" }, label: w.allYears.replace("{n}", count(acrossYears)) };
}
