// The list on "Moji radovi": which works a view holds, their order and the headings they stand under.
import { hrCount, searchMatcher, type ListSort } from "@ductura/ui";
import { filterWorks, type WorkItem, type WorksFilter } from "../read/works-view.ts";
import type { TaskRow } from "../home/model";
import { PUBLISHED_TITLE, type Published } from "../rubric/published";
import { coursesText as t } from "./messages.hr";
import { effectiveDue, matchesState, yearLabel, type RowKind, type StateFilter } from "./model";
import { worksText as w } from "./WorksPage.messages.hr";

/** One work: what the filters ask about it and the row the sheet and the panel are drawn from. */
export type Work = { readonly id: string; readonly item: WorkItem; readonly row: TaskRow; readonly kind: RowKind; readonly late: boolean;
  /** What the teacher published on the submission in force; `leads` when it is the news of the newest year on the page. */
  readonly published?: Published; readonly leads?: boolean };

/** Puts the published grades beside their works. A grade older than a request for rework is said, but does not lead. */
export function withPublished(works: readonly Work[], of: ReadonlyMap<string, Published>): Work[] {
  const newest = works.map((work) => work.item.academicYear).sort().at(-1);
  return works.map((work) => {
    const published = of.get(work.id);
    if (published === undefined) return work;
    const { revision } = work.row;
    const current = work.kind === "submitted" || (revision !== undefined && Date.parse(published.publishedAt) > Date.parse(revision.createdAt));
    return { ...work, published, leads: current && work.item.academicYear === newest };
  });
}

export const WORK_SORTS: readonly ListSort[] = ["rok", "naziv"];
export const GROUP_MODES = ["state", "year", "course", "flat"] as const;
export type GroupMode = (typeof GROUP_MODES)[number];

const dueTime = (item: WorkItem) => {
  const time = Date.parse(effectiveDue(item.dueAt, item.extendedDueAt));
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
};

/** DIZ-POPISI-KONTROLE: the works in the chosen order (the extended deadline counts), without submitted ones when hidden; a published grade is never hidden. */
export function arrangeWorks<T extends Pick<Work, "item" | "kind" | "leads">>(list: readonly T[], order: ListSort, completed: boolean): T[] {
  const kept = completed ? [...list] : list.filter((work) => work.kind !== "submitted" || work.leads);
  if (order === "naziv") return kept.sort((a, b) => a.item.title.localeCompare(b.item.title, "hr"));
  return kept.sort((a, b) => {
    const [x, y] = [dueTime(a.item), dueTime(b.item)];
    return x === y ? 0 : x < y ? -1 : 1;
  });
}

const STATES = ["grade", "explanation", "zapredati", "prosao", "obavijest", "predano"] as const;
const stateOf = ({ kind, late, published, leads }: Work): (typeof STATES)[number] =>
  published && leads ? published.kind : late ? "prosao" : kind === "submitted" ? "predano" : kind === "notice" ? "obavijest" : "zapredati";

/** The headings of the list. By state, only the newest year is split up; the works of each earlier year stand together. */
export function groupWorks(works: readonly Work[], mode: GroupMode): { heading: string | null; items: Work[] }[] {
  const headingOf = (state: (typeof STATES)[number]) => (state === "grade" || state === "explanation" ? PUBLISHED_TITLE[state] : t.filterStates[state]);
  const years = [...new Set(works.map((work) => work.item.academicYear))].sort().reverse();
  const yearHeading = (year: string) => (year === "" ? w.noYear : w.yearHeading.replace("{year}", yearLabel(year)));
  const of = (heading: string | null, has: (work: Work) => boolean) => ({ heading, items: works.filter(has) });
  const byYear = (list: readonly string[]) => list.map((year) => of(yearHeading(year), (work) => work.item.academicYear === year));
  const groups = mode === "flat" ? [of(null, () => true)]
    : mode === "course" ? [...new Set(works.map((work) => work.item.courseName))].map((name) => of(name, (work) => work.item.courseName === name))
      : mode === "year" ? byYear(years)
        : [...STATES.map((state) => of(headingOf(state), (work) => work.item.academicYear === years[0] && stateOf(work) === state)), ...byYear(years.slice(1))];
  return groups.filter((group) => group.items.length > 0);
}

export type Picked = WorksFilter & { readonly state: StateFilter; readonly course: string; readonly tag: string };
export type Tags = Readonly<Record<string, readonly string[]>>;

export const inState = (works: readonly Work[], state: StateFilter) => works.filter((work) => matchesState(work.kind, state, work.late, work.row.revision !== undefined));

export function inFilter(works: readonly Work[], filter: WorksFilter & { readonly course?: string; readonly tag?: string }, tags: Tags = {}): Work[] {
  const match = searchMatcher(filter.q);
  const own = (work: Work) => tags[work.id] ?? [];
  const inYear = new Set(filterWorks(works.map((work) => work.item), { q: "", year: filter.year }).map((item) => item.assignmentId));
  return works.filter((work) => inYear.has(work.id)
    && (!filter.course || work.item.courseName === filter.course)
    && (!filter.tag || own(work).includes(filter.tag))
    // The words are looked for in the title, the course and the student's own tags.
    && match([work.item.title, work.item.courseName, ...own(work)].join(" ")));
}

/** Nothing matches: the one change that finds a work and keeps the rest of what the student asked for. */
export function recoverWorks(works: readonly Work[], picked: Omit<Picked, "course" | "tag"> & Partial<Pick<Picked, "course" | "tag">>, tags: Tags = {}): { change: Partial<Picked>; label: string } | null {
  const { q, year, state, course = "", tag = "" } = picked;
  const count = (list: readonly Work[]) => hrCount(list.length, t.workForms);
  const found = (change: Partial<Picked>) => { const next = { ...picked, ...change }; return inState(inFilter(works, next, tags), next.state); };
  const offer = (change: Partial<Picked>, label: string) => {
    const list = found(change);
    return list.length === 0 ? null : { change, label: label.replace("{n}", count(list)) };
  };
  return (state !== "sve" && (q.trim() !== "" || year !== "" || course !== "" || tag !== "") ? offer({ state: "sve" }, w.allStates) : null)
    ?? (year !== "" && (q.trim() !== "" || state !== "sve" || course !== "" || tag !== "") ? offer({ year: "" }, w.allYears) : null)
    ?? (course !== "" ? offer({ course: "" }, w.allCourses) : null)
    ?? (tag !== "" ? offer({ tag: "" }, w.allTags) : null);
}
