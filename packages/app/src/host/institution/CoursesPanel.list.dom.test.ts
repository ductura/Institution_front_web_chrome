// @vitest-environment jsdom
// What "Kolegiji i akademske godine" shows for a year it has read: empty states, order, plurals, and a person without a
// name shown as such, never as an identifier. The tools on the rows are in CoursesPanel.dom.test.ts. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { institutionHostMessages as h } from "./messages.hr";
import { CoursesPanel } from "./InstitutionPanels";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const t = messagesHr.institutionCourses;
const unnamed = messagesHr.teacherRoles.unnamed;
const uuid = (n: number) => `${String(n).padStart(8, "0")}-1111-4111-8111-111111111111`;
const ANA = { personId: uuid(901), name: { givenName: "Ana", familyName: "Ogledna" } };
const IVO = { personId: uuid(902), name: { givenName: "Ivo", familyName: "Primjer" } };
const NOBODY = { personId: uuid(903), name: null };

type Course = { courseId: string; name: string; students: number; holder: unknown; team: unknown[]; groups: unknown[] };
const course = (n: number, extra: Partial<Course> = {}): Course =>
  ({ courseId: uuid(n), name: `Kolegij ${n}`, students: 0, holder: null, team: [], groups: [], ...extra });

let root: Root | undefined;
let host: HTMLElement;
let asked: (string | null)[] = [];

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
async function show(years: string[], courses: Course[]) {
  asked = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "https://ductura.example.invalid");
    if (url.pathname.endsWith("/academic-years")) return Response.json({ years });
    if (url.pathname.endsWith("/admin/courses")) {
      const year = [...url.searchParams.values()].find((value) => years.includes(value)) ?? null;
      asked.push(year);
      return Response.json({ academicYear: year, courses });
    }
    return Response.json({ pending: [], confirmed: [] });
  }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(CoursesPanel)); });
  await settle();
  for (const more of [...host.querySelectorAll("button")].filter((b) => b.getAttribute("aria-label")?.startsWith(h.courseMore))) {
    await act(async () => { more.click(); });
    await settle();
  }
}
const text = () => host.textContent ?? "";
/** The names of the courses, in the order shown. */
const titles = () => [...host.querySelectorAll('span[id^="kolegij-"]')].map((item) => item.id);
/** The whole row of one course: its name, the line of facts and what opens under it. */
const row = (n: number) => host.querySelector(`#kolegij-${uuid(n)}`)?.closest("li")?.textContent ?? "";

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

describe("the list of courses", () => {
  it("says that the institution has no course yet and asks for no year", async () => {
    await show([], []);
    expect(text()).toContain(t.noCourses);
    expect(text()).toContain(t.emptyNote);
    expect(asked).toEqual([]);
  });

  it("shows an empty year as empty, not as an empty list", async () => {
    await show(["2026/2027"], []);
    expect(text()).toContain(t.emptyYear);
    expect(text()).toContain(t.emptyNote);
    expect(titles()).toEqual([]);
  });

  it("names the chosen year and reads another one when it is chosen", async () => {
    await show(["2026/2027", "2025/2026"], [course(1)]);
    const heading = (year: string) => host.querySelector(`section[aria-label="${t.yearHeading.replace("{year}", year)}"]`);
    const select = [...host.querySelectorAll("select")].find((item) => item.labels?.[0]?.textContent?.startsWith(t.yearsLabel))!;
    expect([...select.options].map((option) => option.textContent)).toEqual(["2026./2027.", "2025./2026."]);
    expect(select.value).toBe("2026/2027");
    expect(heading("2026./2027.")).not.toBeNull();
    await act(async () => { select.value = "2025/2026"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
    expect(asked).toEqual(["2026/2027", "2025/2026"]);
    expect(heading("2025./2026.")).not.toBeNull();
  });

  it("shows one row per course in the order it was read", async () => {
    await show(["2026/2027"], [course(3), course(1), course(2)]);
    expect(titles()).toEqual([3, 1, 2].map((n) => `kolegij-${uuid(n)}`));
  });

  it("shows the holder, the team and each group with its teachers and students", async () => {
    await show(["2026/2027"], [course(1, { holder: ANA, team: [ANA, IVO], groups: [
      { groupId: uuid(11), name: "Grupa A", students: 1, teachers: [IVO] },
      { groupId: uuid(12), name: "Grupa B", students: 4, teachers: [ANA, IVO] },
      { groupId: uuid(13), name: "Grupa C", students: 5, teachers: [] },
    ] })]);
    const shown = row(1);
    expect(shown).toContain(`${t.holder}: Ana Ogledna`);
    expect(shown).toContain(`${t.team}: Ana Ogledna, Ivo Primjer`);
    expect(shown).toContain(`${t.groupTeacher.one}: Ivo Primjer`);
    expect(shown).toContain(`${t.groupTeacher.many}: Ana Ogledna, Ivo Primjer`);
    expect(shown).toContain(t.noTeacher);
    expect(shown).toContain(t.noTeacherNote);
    for (const count of ["1 student", "4 studenta", "5 studenata"]) expect(shown).toContain(count);
  });

  it("says when a course has no holder, team or groups", async () => {
    await show(["2026/2027"], [course(1)]);
    expect(row(1)).toContain(`${t.holder}: ${t.noHolder}`);
    expect(row(1)).toContain(`${t.team}: ${t.noTeam}`);
    expect(row(1)).toContain(t.noGroups);
  });

  it("shows a person without a name as such, never as an identifier", async () => {
    await show(["2026/2027"], [course(1, { holder: NOBODY, team: [NOBODY], groups: [{ groupId: uuid(11), name: "Grupa A", students: 0, teachers: [NOBODY] }] })]);
    expect(row(1).split(unnamed).length).toBeGreaterThan(3);
    expect(text()).not.toContain(NOBODY.personId);
  });

  it("writes the number of enrolled students in the right Croatian form", async () => {
    const forms = [[0, "0 upisanih studenata"], [1, "1 upisan student"], [2, "2 upisana studenta"], [5, "5 upisanih studenata"],
      [11, "11 upisanih studenata"], [21, "21 upisan student"], [22, "22 upisana studenta"], [112, "112 upisanih studenata"]] as const;
    await show(["2026/2027"], forms.map(([students], i) => course(i + 1, { students })));
    forms.forEach(([students, form], i) => expect(row(i + 1), String(students)).toContain(form));
  });
});
