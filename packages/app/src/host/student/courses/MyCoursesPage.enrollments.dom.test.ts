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
import { HostContext, type HostValue } from "../../context";
import { MyCoursesPage } from "./CoursesPages";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/zadaci/kolegiji" }, role: "student" } as unknown as HostValue;
const A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d62";
const NO_TASK = "U ovom kolegiju zasad nema zadatka.";
const task = { id: "t1", title: "Izmišljeni esej", dueAt: "2099-01-01T00:00:00.000Z", noticeFirst: false };
const enrolment = (courseId: string, courseName: string) => ({ courseId, courseName, academicYear: "2026/2027", group: null, enrolledAt: "2026-10-01T08:00:00.000Z" });

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; enrollments.mockReset(); });

async function page(courses: unknown[]) {
  const { readCourses } = await import("./read");
  (readCourses as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({ kind: "ready", courses, states: null });
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(MyCoursesPage, {}))); });
  return host;
}
const headings = (host: HTMLElement) => Array.from(host.querySelectorAll('section[aria-labelledby^="kolegij-"] h2')).map((e) => e.textContent);

describe("Moji kolegiji with enrolments", () => {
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
    expect(host.querySelector('a[href*="/rad/"]')).toBeNull();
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
    expect(host.textContent).toContain("Izmišljeni esej");
    expect(host.textContent).not.toContain(NO_TASK);
  });
});
