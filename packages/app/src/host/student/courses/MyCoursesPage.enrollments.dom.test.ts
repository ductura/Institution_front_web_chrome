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
const names = (host: HTMLElement) => Array.from(host.querySelectorAll("li strong")).map((e) => e.textContent);
const row = (host: HTMLElement, id: string) => host.querySelector<HTMLButtonElement>(`#kolegij-${id}`)!;
const panel = (host: HTMLElement) => host.querySelector("#odabrani-kolegij")!;
const violations = async (host: HTMLElement) =>
  (await axe.run(host, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

describe("Moji kolegiji with enrolments", () => {
  it("shows a revision instead of an already submitted task and keeps the previous receipt in the chosen course", async () => {
    const returns = vi.spyOn(nextRead, "readReturns").mockResolvedValue(new Map([["t1", {
      createdAt: "2026-12-20T08:00:00Z", dueAt: "2099-12-22T09:00:00Z",
    }]]));
    const host = await page([{ id: A, name: "Kolegij", assignments: [task] }], new Map(), {
      states: new Map([["t1", "submitted"]]),
      submitted: new Map([["t1", { submittedAt: "2026-12-19T08:00:00Z", afterDeadline: false }]]),
    });
    expect(returns).toHaveBeenCalledTimes(1);
    expect(panel(host).textContent).toContain("Predano 0 od 1");
    const line = host.querySelector('[data-id="t1"]')!;
    expect(line.textContent).toContain("Na doradi, rok za doradu 22. 12.");
    expect(line.querySelector('a[aria-label^="Nastavi doradu"]')?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/t1");
    expect(line.querySelector('a[aria-label^="Prethodna predaja"]')?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/t1/predaja/potvrda");
  });

  it.each([
    ["course", `a[aria-label][href="/aplikacija/student/moji-kolegiji/${A}"]`, `course:${A}`],
    ["task of it", '[data-id="t1"] a', "t1"],
  ])("returns to the same %s after reordering and a late revision read", async (_, selector, key) => {
    const visits = new Map<string, Map<string, unknown>>();
    const courses = [{ id: A, name: "Kolegij", assignments: [task] }, { id: B, name: "Drugi", assignments: [] }];
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const host = await page(courses, visits);
    act(() => row(host, A).click());
    const link = host.querySelector<HTMLAnchorElement>(selector)!;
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
    expect(document.activeElement).toBe(returned.querySelector(selector));
  });

  it("keeps the chosen course after the list changes order, also when the arrows chose it", async () => {
    const visits = new Map<string, Map<string, unknown>>();
    const courses = [A, B, "c"].map(id => ({ id, name: "Kolegij " + id, assignments: [] }));
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [] } });
    const host = await page(courses, visits);
    row(host, A).focus();
    act(() => { row(host, A).dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); });
    expect(document.activeElement).toBe(row(host, B));
    expect(panel(host).querySelector("h2")?.textContent).toBe("Kolegij " + B);
    act(() => root?.unmount());
    host.remove();
    const returned = await page([courses[0], courses[2], courses[1]], visits);
    expect(panel(returned).querySelector("h2")?.textContent).toBe("Kolegij " + B);
    expect(row(returned, B).getAttribute("aria-expanded")).toBe("true");
  });

  it("shows an enrolled course without a task with the no-task message, and does not double a course both lists have", async () => {
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [enrolment(A, "Kolegij sa zadatkom"), enrolment(B, "Kolegij bez zadatka")] } });
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    expect(names(host)).toEqual(["Kolegij sa zadatkom", "Kolegij bez zadatka"]);
    expect(row(host, B).textContent).toContain("Bez zadataka");
    expect(host.textContent).not.toContain(NO_TASK);
    await act(async () => row(host, B).click());
    expect(panel(host).textContent).toContain(NO_TASK);
    expect(panel(host).querySelector("li[data-row-kind]")).toBeNull();
    // One main link, named with the course.
    expect(Array.from(panel(host).querySelectorAll("a")).map((a) => [a.getAttribute("href"), a.textContent, a.getAttribute("aria-label")]))
      .toEqual([[`/aplikacija/student/moji-kolegiji/${B}`, "Otvori kolegij", "Otvori kolegij: Kolegij bez zadatka"]]);
    expect(await violations(host)).toEqual([]);
  });

  it("shows an enrolled course even when the tasks list is empty (no empty state)", async () => {
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [enrolment(B, "Samo upisan kolegij")] } });
    const host = await page([]);
    expect(names(host)).toEqual(["Samo upisan kolegij"]);
    expect(host.textContent).toContain(NO_TASK);
  });

  it.each([
    ["an error answer", () => Promise.resolve({ ok: false, status: 500 })],
    ["a thrown call", () => Promise.reject(new Error("x"))],
  ])("keeps the task-only list when the enrolments read fails (%s)", async (_name, fail) => {
    enrollments.mockImplementation(fail);
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    expect(names(host)).toEqual(["Kolegij sa zadatkom"]);
    expect(host.textContent).toContain("Ogledni esej");
    expect(host.textContent).not.toContain(NO_TASK);
  });

  it("KOL-WEB-SEMESTAR: groups the courses by semester under a heading, with the count and ECTS", async () => {
    const C = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d63";
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [
      { ...enrolment(A, "Kolegij sa zadatkom"), semester: "summer", ects: 5 },
      { ...enrolment(B, "Zimski kolegij"), semester: "winter", ects: 5.5 },
      { ...enrolment(C, "Kolegij bez semestra"), semester: null, ects: null },
    ] } });
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    const groups = Array.from(host.querySelectorAll("[data-semester]"));
    expect(groups.map((g) => g.querySelector("h3")?.textContent)).toEqual(["Zimski semestar1 kolegij, 5,5 ECTS", "Ljetni semestar1 kolegij, 5 ECTS", expect.stringMatching(/^Ostali kolegiji1 kolegij/u)]);
    expect(groups.map((g) => Array.from(g.querySelectorAll("strong")).map((e) => e.textContent))).toEqual([["Zimski kolegij"], ["Kolegij sa zadatkom"], ["Kolegij bez semestra"]]);
    // The course with the nearest task is the one that is open.
    expect(panel(host).querySelector("h2")?.textContent).toBe("Kolegij sa zadatkom");
    expect(panel(host).textContent).toContain("5 ECTS");
    expect(host.textContent).not.toContain("Cijela godina");
    // The only style is the width of the bar, set through the CSSOM: no style attribute for the CSP.
    expect(Array.from(host.querySelectorAll("[style]")).map((e) => e.getAttribute("style")).filter((s) => !/^width: [\d.]+%;$/u.test(s ?? ""))).toEqual([]);
    expect(await violations(host)).toEqual([]);
  });

  it("KOL-WEB-SEMESTAR: stays the flat list, with no semester heading, when no enrolment has a semester", async () => {
    enrollments.mockResolvedValue({ ok: true, status: 200, body: { enrollments: [enrolment(A, "Kolegij sa zadatkom"), { ...enrolment(B, "Drugi"), semester: null }] } });
    const host = await page([{ id: A, name: "Kolegij sa zadatkom", assignments: [task] }]);
    expect(host.querySelector("[data-semester]")).toBeNull();
    expect(names(host)).toEqual(["Kolegij sa zadatkom", "Drugi"]);
  });
});
