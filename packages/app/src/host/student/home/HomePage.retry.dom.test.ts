// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, expect, it, vi } from "vitest";
import { preloadLazyParts } from "../../lazy-part";
import { HomePage } from "./HomePage";
import { homeText as t } from "./messages.hr";

beforeAll(() => preloadLazyParts());

const call = vi.hoisted(() => vi.fn());
vi.mock("../../../../../../src/client/api.ts", async (original) => ({ ...await original<object>(), createApi: () => call }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./Guide", () => ({ Guide: () => null }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("../courses/read", () => ({ readHomeExtras: async () => null, serverHistory: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("retries an unconfirmed empty list and keeps available tasks without guessing their state", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const assignment = { id: "task", title: "Probni esej", dueAt: "2099-01-01T00:00:00Z" };
  const course = { id: "course", name: "Probni kolegij", assignments: [assignment] };
  let attempt = 0;
  let enrollmentReads = 0;
  call.mockImplementation(async (route: string) => {
    if (route === "student.enrollments.get") enrollmentReads++;
    if (route === "student.assignments.get") return { ok: true, body: { courses: ++attempt === 1 ? [] : [course] } };
    if (route === "student.mentored-assignments.get") return { ok: true, body: { assignments: [] } };
    if (route === "student.assignment-work.get" && attempt === 3) return { ok: true, body: { assignments: [{ assignmentId: assignment.id, workState: "not_started" }] } };
    return { ok: false, status: 503 };
  });
  const retry = () => act(async () => { Array.from(host.querySelectorAll("button")).find(b => b.textContent === t.retry)!.click(); });
  try {
    await act(async () => { root.render(createElement(HomePage)); });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t.errorBody);
    expect(host.textContent).not.toContain(t.emptyHeading);
    expect(enrollmentReads).toBe(1);
    await retry();
    expect(host.textContent).toContain(assignment.title);
    expect(host.textContent).toContain(course.name);
    expect(host.textContent).toContain(t.stateUnknown);
    expect(host.textContent).not.toContain(t.mz.notStarted);
    await retry();
    expect(host.textContent).not.toContain(t.stateUnknown);
    expect(host.textContent).toContain(t.mz.notStarted);
    expect(enrollmentReads).toBe(1);
  } finally {
    act(() => root.unmount());
  }
});

it("still lists additional enrollments when the known courses have no assignments", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  call.mockImplementation(async (route: string) => {
    if (route === "student.assignments.get") return { ok: true, body: { courses: [{ id: "a", name: "Prvi kolegij", assignments: [] }] } };
    if (route === "student.mentored-assignments.get" || route === "student.assignment-work.get") return { ok: true, body: { assignments: [] } };
    if (route === "student.enrollments.get") return { ok: true, body: { enrollments: [{ courseId: "b", courseName: "Drugi kolegij", group: null }] } };
    return { ok: false, status: 503 };
  });
  try {
    await act(async () => { root.render(createElement(HomePage)); });
    expect(host.textContent).toContain("Prvi kolegij");
    expect(host.querySelector('a[href="/aplikacija/student/moji-kolegiji/b"]')?.textContent).toContain("Drugi kolegij");
    expect(host.textContent).not.toContain(t.emptyHeading);
  } finally {
    act(() => root.unmount());
  }
});
