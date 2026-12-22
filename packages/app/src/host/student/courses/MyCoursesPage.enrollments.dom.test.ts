// @vitest-environment jsdom
// WEB-STUDENT-KOLEGIJI: "Moji kolegiji" adds the enrolled courses without a task (student.enrollments.get) to the
// task courses, by id, and stays as it was when that read fails. Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const { enrollments } = vi.hoisted(() => ({ enrollments: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("./read", async (original) => ({
  ...(await original<object>()),
  readCourses: vi.fn(),
  readExtensions: vi.fn(async () => new Map()),
}));
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (id: string) => (id === "student.enrollments.get" ? enrollments() : { ok: false, status: 500 }),
  goToSignIn: () => undefined,
}));
import * as nextRead from "../home/next-read";
import { HostContext, type HostValue } from "../../context";
import { ReturnContext } from "../../shared/return-state";
import * as display from "../../settings/display/Appearance";
import { MyCoursesPage } from "./CoursesPages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/student/moji-kolegiji" }, role: "student" } as unknown as HostValue;
const A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d62";
const NO_TASK = "U ovom kolegiju zasad nema zadatka.";
const task = { id: "t1", title: "Ogledni esej", dueAt: "2099-01-01T00:00:00.000Z", noticeFirst: false };
const enrolment = (courseId: string, courseName: string) => ({ courseId, courseName, academicYear: "2026/2027", group: null, enrolledAt: "2026-10-01T08:00:00.000Z" });

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; enrollments.mockReset(); vi.restoreAllMocks(); });

async function page(courses: unknown[], visits = new Map<string, Map<string, unknown>>(), facts: object = {}) {
  const { readCourses } = await import("./read");
  (readCourses as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ kind: "ready", courses, states: null, ...facts });
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(ReturnContext.Provider, { value: visits }, h(MyCoursesPage, {})))); });
  return host;
}
const headings = (host: HTMLElement) => Array.from(host.querySelectorAll('section[aria-labelledby^="kolegij-"] h2')).map((e) => e.textContent);

describe("Moji kolegiji with enrolments", () => {
  it("shows a revision instead of an already submitted task and keeps the previous receipt in the expanded course", async () => {
    const returns = vi.spyOn(nextRead, "readReturns").mockResolvedValue(new Map([["t1", {
      createdAt: "2026-12-20T08:00:00Z", dueAt: "2099-12-22T09:00:00Z",
    }]]));
    const host = await page([{ id: A, name: "Kolegij", assignments: [task] }], new Map(), {
      states: new Map([["t1", "submitted"]]),
      submitted: new Map([["t1", { submittedAt: "2026-12-19T08:00:00Z", afterDeadline: false }]]),
    });
    expect(returns).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("0/1");
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Zadaci · Kolegij"]')!.click());
    const row = host.querySelector('[data-id="t1"]')!;
    expect(row.textContent).toContain("Rok za doradu: 22. prosinca 2099.");
    expect(row.querySelector('a[aria-label^="Nastavi doradu"]')?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/t1");
    expect(row.querySelector('a[aria-label^="Prethodna predaja"]')?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/t1/predaja/potvrda");
  });

  it.each([
    ["course", `/aplikacija/student/moji-kolegiji/${A}`, `course:${A}`],
    ["expanded task", "/aplikacija/student/radni-prostor/t1", "t1"],
  ])("returns to the same %s after reordering and a late revision read", async (_, href, key) => {
    const visits = new Map<string, Map<string, unknown>>();
    const courses = [{ id: A, name: "Kolegij", assignments: [task] }, { id: B, name: "Drugi", assignments: [] }];
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const host = await page(courses, visits);
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Zadaci · Kolegij"]')!.click());
    const link = host.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!;
    link.addEventListener("click", event => event.preventDefault());
    act(() => link.click());
    act(() => root?.unmount());
    host.remove();
    let finish!: () => void;
    vi.spyOn(nextRead, "readReturns").mockImplementation(() => new Promise(resolve => {
      finish = () => resolve(new Map());
    }));
    const returned = await page([...courses].reverse(), visits, { states: new Map([["t1", "in_progress"]]) });
    expect(scroll).not.toHaveBeenCalled();
    await act(async () => finish());
    expect(scroll).toHaveBeenCalled();
    expect(returned.querySelector("[data-returned]")?.getAttribute("data-return-row")).toBe(key);
    expect(document.activeElement).toBe(returned.querySelector(`a[href="${href}"]`));
  });

  it("returns to the course selected by the Focus pager even after the list changes order", async () => {
    vi.spyOn(display, "useAppearance").mockReturnValue(display.parseAppearance('{"look":"Focus"}'));
    const visits = new Map<string, Map<string, unknown>>();
    const courses = [A, B, "c"].map(id => ({ id, name: "Kolegij " + id, assignments: [] }));
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [] } });
    const host = await page(courses, visits);
    act(() => host.querySelector<HTMLButtonElement>('button[aria-label="Sljedeće"]')!.click());
    expect(headings(host)).toEqual(["Kolegij " + B]);
    act(() => root?.unmount());
    host.remove();
    const returned = await page([courses[0], courses[2], courses[1]], visits);
    expect(headings(returned)).toEqual(["Kolegij " + B]);
    expect(returned.textContent).toContain("3 od 3");
  });

  it("shows an enrolled course without a task with the no-task message, and does not double a course both lists have", async () => {
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [enrolment(A, "Kolegij sa zadatkom"), enrolment(B, "Kolegij bez zadatka")] } });
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    expect(headings(host).filter((n) => n === "Kolegij sa zadatkom")).toHaveLength(1);
    const added = host.querySelector(`section[aria-labelledby="kolegij-${B}"]`)!;
    expect(added.textContent).toContain("Kolegij bez zadatka");
    expect(added.textContent).toContain(NO_TASK);
    expect(host.textContent?.split(NO_TASK).length).toBe(2);
    // Daniel 6. 12.: the page lists only courses; no task row and no link that opens a work.
    expect(host.querySelector("li[data-row-kind]")).toBeNull();
    expect(host.querySelector('a[href*="/student/radni-prostor/"]')).toBeNull();
    // DIZ-KARTICE-KOLEGIJI: one link per card, "Otvori kolegij" as on a "Moji zadaci" card, named with the course.
    expect(Array.from(added.querySelectorAll("a")).map((a) => [a.getAttribute("href"), a.textContent, a.getAttribute("aria-label")]))
      .toEqual([[`/aplikacija/student/moji-kolegiji/${B}`, "Otvori kolegij", "Otvori kolegij: Kolegij bez zadatka"]]);
    const violations = (await axe.run(host, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);
    expect(violations).toEqual([]);
  });

  it("shows an enrolled course even when the tasks list is empty (no empty state)", async () => {
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [enrolment(B, "Samo upisan kolegij")] } });
    const host = await page([]);
    expect(headings(host)).toEqual(["Samo upisan kolegij"]);
    expect(host.textContent).toContain(NO_TASK);
  });

  it.each([
    ["an error answer", () => Promise.resolve({ ok: false, status: 500 })],
    ["a thrown call", () => Promise.reject(new Error("x"))],
  ])("keeps the task-only list when the enrolments read fails (%s)", async (_name, fail) => {
    enrollments.mockImplementation(fail);
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    expect(headings(host)).toEqual(["Kolegij sa zadatkom"]);
    expect(host.textContent).toContain("Ogledni esej");
    expect(host.textContent).not.toContain(NO_TASK);
  });

  it("KOL-WEB-SEMESTAR: groups the courses by semester under h2, with the count and ECTS, the courses as h3", async () => {
    const C = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d63";
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [
      { ...enrolment(A, "Kolegij sa zadatkom"), semester: "summer", ects: 5 },
      { ...enrolment(B, "Zimski kolegij"), semester: "winter", ects: 5.5 },
      { ...enrolment(C, "Kolegij bez semestra"), semester: null, ects: null },
    ] } });
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    const groups = Array.from(host.querySelectorAll('section[aria-labelledby^="semestar-"]'));
    expect(groups.map((g) => g.querySelector("h2")?.textContent)).toEqual(["Zimski semestar", "Ljetni semestar", "Ostali kolegiji"]);
    expect(groups[0]?.textContent).toContain("1 kolegij, 5,5 ECTS");
    expect(groups[2]?.textContent).toContain("1 kolegij");
    expect(groups.map((g) => Array.from(g.querySelectorAll("h3")).map((e) => e.textContent))).toEqual([["Zimski kolegij"], ["Kolegij sa zadatkom"], ["Kolegij bez semestra"]]);
    expect(groups[1]?.querySelector(`section[aria-labelledby="kolegij-${A}"]`)?.textContent).toContain("5 ECTS");
    expect(host.textContent).not.toContain("Cijela godina");
    // DIZ-KARTICE-KOLEGIJI: no style attribute; the only one jsdom shows is the task card's bar, set through the CSSOM.
    expect(Array.from(host.querySelectorAll("[style]")).map((e) => e.getAttribute("style")).filter((s) => !/^--left: [\d.]+;$/u.test(s ?? ""))).toEqual([]);
    const violations = (await axe.run(host, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);
    expect(violations).toEqual([]);
  });

  it("KOL-WEB-SEMESTAR: stays the flat list, with no semester heading, when no enrolment has a semester", async () => {
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [enrolment(A, "Kolegij sa zadatkom"), { ...enrolment(B, "Drugi"), semester: null }] } });
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    expect(host.querySelector('section[aria-labelledby^="semestar-"]')).toBeNull();
    expect(headings(host)).toEqual(["Kolegij sa zadatkom", "Drugi"]);
  });
});
