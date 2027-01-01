import { type Command } from "@ductura/ui";

import type { MyCourse } from "../../../../../../src/components/student/my-assignments-read.ts";
import { inboxRoute, type InboxItem } from "../notifications/inbox";
import { textOf, type Deadlines, type WithdrawnAssignments } from "../notifications/notifications-state";
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { searchText } from "./messages.hr";

/** What the student's search reads once, on the first open: the courses with their tasks, and the newest notifications. */
export type SearchData = {
  readonly works?: ReadonlyMap<string, string> | undefined;
  readonly courses: readonly MyCourse[];
  readonly notifications: readonly InboxItem[];
  /** Tasks whose latest submission event is a withdrawal; their recorded-submission line says so, as in the bell. */
  readonly withdrawn?: WithdrawnAssignments;
};

/** The palette's lines and where each leads (a route of the app, without the base). */
export type SearchIndex = {
  readonly teacherTasks?: ReadonlyMap<string, { courseId: string; title: string }>;
  readonly incompleteRosters?: boolean;
  readonly commands: readonly Command[];
  readonly routes: ReadonlyMap<string, string>;
};

/** The deadline that applies: the extended one when the teacher gave it (as the bell reads it). */
const due = (a: MyCourse["assignments"][number]) => (typeof a.extendedDueAt === "string" && a.extendedDueAt !== "" ? a.extendedDueAt : a.dueAt);
const time = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
};

/**
 * The lines of the search (STU-PRETRAGA). Tasks come first, the ones still open soonest first and
 * the past ones after them; each names its course, so "ekonomija" finds the tasks of that course too.
 * Courses follow. Notifications are found only by a typed query: the bell already lists them.
 */
export function searchIndex(data: SearchData, now: number, stamp: Stamp = DEFAULT_STAMP): SearchIndex {
  const routes = new Map<string, string>();
  const tasks = data.courses.flatMap((course) => course.assignments.map((a) => ({ a, course })));
  const open = tasks.filter(({ a }) => time(due(a)) >= now).sort((x, y) => time(due(x.a)) - time(due(y.a)));
  const past = tasks.filter(({ a }) => time(due(a)) < now).sort((x, y) => time(due(y.a)) - time(due(x.a)));
  const taskLines: Command[] = [...open, ...past].map(({ a, course }) => {
    const id = `task:${a.id}`;
    routes.set(id, `/zadatak/${encodeURIComponent(a.id)}`);
    const when = Number.isNaN(Date.parse(due(a))) ? {} : { hint: `${searchText.due} ${stamp.date(due(a))}`, dated: true };
    return { id, label: a.title, detail: course.name, ...when, group: searchText.groups.tasks };
  });
  const courseLines: Command[] = data.courses.map((course) => {
    const id = `course:${course.id}`;
    routes.set(id, `/zadaci/kolegiji/${encodeURIComponent(course.id)}`);
    return { id, label: course.name, hint: searchText.taskCount(course.assignments.length), group: searchText.groups.courses };
  });
  const works: Command[] = [];
  for (const { a, course } of tasks) {
    const state = data.works?.get(a.id);
    if (state !== "submitted" && (state !== "in_progress" || a.noticeFirst)) continue;
    const id = `work:${a.id}`;
    const submitted = state === "submitted";
    routes.set(id, `/student/radni-prostor/${encodeURIComponent(a.id)}${submitted ? "/predaja/potvrda" : ""}`);
    works.push({ id, label: a.title, hint: `${course.name}, ${submitted ? "predano" : "u izradi"}`, group: "Radovi", searchOnly: true });
  }
  const deadlines: Deadlines = new Map(tasks.map(({ a }) => [a.id.toLowerCase(), { title: a.title, dueAt: due(a) }]));
  const noticeLines: Command[] = data.notifications.map((n) => {
    const id = `notice:${n.id}`;
    routes.set(id, inboxRoute(n));
    return { id, label: textOf(n, deadlines, data.withdrawn, stamp), hint: stamp.dateTime(n.createdAt), group: searchText.groups.notices, searchOnly: true };
  });
  return { commands: [...taskLines, ...courseLines, ...works, ...noticeLines], routes };
}
