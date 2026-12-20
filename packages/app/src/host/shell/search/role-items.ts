import { type Command } from "@ductura/ui";

import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { createApi } from "@/client/api";
import { readTeacherCourses, type TeacherCoursesCall } from "@/components/teacher/teacher-courses-read";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { readAcademicYears, readAdminCourses, readTeacherRoles } from "../../institution/reads";
import { displayName, yearLabel } from "../../institution/views";
import { taskPaths } from "../../teacher/assignment-card/model";
import { rosterPath } from "../../teacher/n04/model";
import type { SearchIndex } from "./search-model";

type Add = (id: string, label: string, group: string, hint: string, route: string, searchOnly?: boolean) => void;

async function administrator(add: Add) {
  const years = await readAcademicYears();
  if (years.kind !== "ok") throw new Error(years.kind);
  // Match the newest year selected by the institution's course list.
  const year = years.value[0];
  if (!year) return;
  const courses = await readAdminCourses(year);
  if (courses.kind !== "ok") throw new Error(courses.kind);
  for (const c of courses.value) add("adminCourse:" + c.courseId, c.name, "Kolegiji", yearLabel(year), "/ustanova/kolegiji");
}

async function users(add: Add) {
  const roles = await readTeacherRoles();
  if (roles.kind !== "ok") throw new Error(roles.kind);
  const t = messagesHr.teacherRoles;
  for (const status of ["pending", "confirmed"] as const) {
    for (const user of roles.value[status]) {
      if (user.name) add("user:" + user.personId, displayName(user.name, t.unnamed),
        "Korisnici", t[status].heading, "/ustanova/korisnici", true);
    }
  }
}

async function teacher(add: Add, stamp: Stamp) {
  const call = createApi();
  const result = await readTeacherCourses(call as unknown as TeacherCoursesCall);
  if (result.kind !== "ready") throw new Error(result.kind);
  for (const course of result.courses) {
    add("course:" + course.id, course.name, "Kolegiji", yearLabel(course.academicYear),
      "/nastavnik/moji-kolegiji/" + encodeURIComponent(course.id));
  }
  const tasks = new Map<string, { courseId: string; title: string }>();
  for (const course of result.courses) {
    for (const a of course.assignments) {
      tasks.set(a.id, { courseId: course.id, title: a.title });
      const due = Number.isFinite(Date.parse(a.dueAt)) ? ", rok " + stamp.date(a.dueAt) : "";
      const path = "/nastavnik/zadatak/" + encodeURIComponent(a.id);
      add("assignment:" + a.id, a.title, "Zadaci", course.name + due, path);
      const links = taskPaths(a.id);
      add("submissions:" + a.id, "Predaje za " + a.title, "Predaje", course.name, links.submissions, true);
      add("fast:" + a.id, "Brz put: " + a.title, "Pregled radova", course.name, links.fastPath, true);
    }
  }
  return tasks;
}

async function students(add: Add, existing: SearchIndex, live: () => boolean) {
  const call = createApi();
  // One roster read per course, never one per student or assignment.
  const courses = existing.commands.filter(c => c.id.startsWith("course:"))
    .map(c => ({ id: c.id.slice("course:".length), name: [c.label, c.hint].filter(Boolean).join(", ") }));
  let missing = 0;
  for (let i = 0; i < courses.length && live(); i += 3) {
    const rows = await Promise.all(courses.slice(i, i + 3).map(async (course) => {
      const response = await call("teacher.course-students.get",
        { params: { courseId: course.id }, query: undefined, body: undefined }).catch(() => null);
      return { course, response };
    }));
    for (const { course, response } of rows) {
      if (response?.status === 401) throw new Error("signedOut");
      if (!response?.ok) {
        missing++;
        continue;
      }
      for (const s of response.body.students) {
        const name = [s.givenName, s.familyName].filter(Boolean).join(" ");
        if (!name) continue;
        add("student:" + course.id + ":" + s.studentId, name, "Studenti", course.name, rosterPath(course.id), true);
        // Match the overview's live-work links. Join only to a task in this
        // teacher's course. No separate requests, document text or saved names.
        for (const work of s.assignments ?? []) {
          const task = existing.teacherTasks?.get(work.assignmentId);
          if (!task || task.courseId !== course.id || work.workState === "not_started") continue;
          const doc = work.documentId;
          if (!doc || !/^[\w-]+$/.test(doc)) continue;
          const state = work.workState === "submitted" ? "Predano" : "U pisanju";
          add("work:" + course.id + ":" + work.assignmentId + ":" + s.studentId,
            task.title, "Radovi", [name, course.name, state].join(", "), "/nastavnik/rad/" + encodeURIComponent(doc), true);
        }
      }
    }
  }
  if (missing > 0 && missing === courses.length) throw new Error("rostersUnavailable");
  return missing > 0;
}

function index(existing?: SearchIndex) {
  const commands: Command[] = [...(existing?.commands ?? [])];
  const routes = new Map(existing?.routes);
  const add: Add = (id, label, group, hint, route, searchOnly = false) => {
    if (routes.has(id)) return;
    routes.set(id, route);
    commands.push({ id, label, group, hint, searchOnly });
  };
  return { commands, routes, add };
}

export async function readRoleItems(role: "teacher" | "admin", stamp: Stamp = DEFAULT_STAMP): Promise<SearchIndex> {
  const { commands, routes, add } = index();
  if (role === "teacher") return { commands, routes, teacherTasks: await teacher(add, stamp) };
  await administrator(add);
  return { commands, routes };
}

/** Fetch people only after a typed query. No names are cached between searches. */
export async function readPeople(role: "teacher" | "admin", existing: SearchIndex, live = () => true): Promise<SearchIndex> {
  const { commands, routes, add } = index(existing);
  const incompleteRosters = role === "teacher" && await students(add, existing, live);
  if (role === "admin") await users(add);
  return { commands, routes, incompleteRosters };
}
