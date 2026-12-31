// @vitest-environment jsdom
// "Moji radovi": a published grade comes first, and only what the server answered is ever said.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ grades: {} as Record<string, unknown>, asked: [] as string[], signIn: vi.fn(), retry: vi.fn(), numbers: "ready" }));
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  goToSignIn: api.signIn,
  createApi: () => async (operation: string, input: { params?: { documentId?: string } }) => {
    const id = input?.params?.documentId ?? "";
    if (operation === "student.work-grade.get") { api.asked.push(id); return api.grades[id] ?? { ok: true, status: 200, body: { official: false, grade: null, history: [] } }; }
    if (operation === "student.assessment-publication.get") return { ok: true, status: 200, body: { publication: null } };
    return { ok: false, status: 404, code: "not_found" };
  },
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./read", () => ({ serverHistory: vi.fn(), readCourses: vi.fn(), readExtensions: async () => new Map() }));
vi.mock("../home/next-read", () => ({ readReturns: async () => new Map() }));
vi.mock("../action-log/ActionLog", () => ({ default: () => null }));
vi.mock("../course-stages/CourseStages", () => ({ useCourseStages: () => ({ view: null }), StagesStatus: () => null }));
vi.mock("../my-numbers/MyNumbers", () => {
  const items = ["a1", "a2", "a3"].map((assignmentId) => ({ work: { assignmentId, workId: `rad-${assignmentId}` } }));
  const read = { ready: { view: { kind: "ready", items }, retry: api.retry }, unavailable: { view: { kind: "unavailable" }, retry: api.retry } };
  return { useMyNumbers: () => read[api.numbers as keyof typeof read], NumbersStatus: () => null, NumbersStrip: () => null };
});

import { HostContext, type HostValue } from "../../context";
import { PUBLISHED_UNREAD } from "../rubric/published";
import { readCourses } from "./read";
import { MyWorksPage } from "./WorksPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const published = { ok: true, status: 200, body: { official: false, history: [], grade: { id: "g1", grade: "3", previousGrade: null, reason: null, publishedAt: "2026-12-20T10:00:00Z" } } };
const failed = { ok: false, status: 503, code: "unavailable" };
const assignment = (id: string, title: string) => ({ id, title, dueAt: "2099-01-01T00:00:00Z", noticeFirst: false });
let root: Root;
beforeEach(() => { api.grades = {}; api.asked = []; api.numbers = "ready"; vi.clearAllMocks(); });
afterEach(() => act(() => root.unmount()));

async function page() {
  const host = document.createElement("main");
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  const sent = { submittedAt: "2026-12-10T10:00:00Z", afterDeadline: false };
  vi.mocked(readCourses).mockResolvedValue({ kind: "ready",
    courses: [{ id: "c1", name: "Ogledni kolegij", academicYear: "2026/2027", assignments: [assignment("a1", "Esej"), assignment("a2", "Osvrt"), assignment("a3", "Projekt")] }],
    states: new Map([["a1", "submitted"], ["a2", "submitted"], ["a3", "in_progress"]]), submitted: new Map([["a1", sent], ["a2", sent]]) });
  root = createRoot(host);
  await act(async () => root.render(h(HostContext.Provider, { value }, h(MyWorksPage, { filter: { q: "", year: "" } }))));
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  return host;
}

const again = (host: HTMLElement) => [...host.querySelectorAll("button")].find((b) => b.textContent === "Pokušaj ponovno")!;

it("puts the published grade first in the list, with the way to its explanation", async () => {
  api.grades["rad-a2"] = published;
  const host = await page();
  expect(host.querySelector("[data-return-row]")!.textContent).toMatch(/Osvrt.*Ocjena je objavljena.*3/);
  expect(host.textContent!.match(/Ocjena je objavljena/g)!.length).toBeGreaterThan(1);
  await act(async () => host.querySelector<HTMLButtonElement>("#radovi-a2")!.click());
  expect(host.querySelector('a[aria-label="Pročitaj obrazloženje: Osvrt"]')!.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/a2?ocjena=1");
  expect(host.querySelector('a[aria-label="Otvori potvrdu: Osvrt"]')!.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/a2/predaja/potvrda");
});

it("asks about submitted works only, and says nothing of a grade that is not published", async () => {
  const host = await page();
  expect([...api.asked].sort()).toEqual(["rad-a1", "rad-a2"]);
  expect(host.textContent).not.toMatch(/je objavljen|provjeriti je li/);
});

it("keeps what was read when another read fails, and reads again on request", async () => {
  api.grades["rad-a1"] = failed;
  api.grades["rad-a2"] = published;
  const host = await page();
  expect(host.textContent).toContain("Ocjena je objavljena");
  expect(host.querySelector("[role=alert]")!.textContent).toContain(PUBLISHED_UNREAD);
  delete api.grades["rad-a1"];
  await act(async () => again(host).click());
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
  expect(host.textContent).not.toContain(PUBLISHED_UNREAD);
});

it("asks for the list of works again when that could not be read", async () => {
  api.numbers = "unavailable";
  const host = await page();
  expect(api.asked).toEqual([]);
  expect(host.querySelector("[role=alert]")!.textContent).toContain(PUBLISHED_UNREAD);
  await act(async () => again(host).click());
  expect(api.retry).toHaveBeenCalledOnce();
});

it("asks to sign in again when the session ended", async () => {
  api.grades["rad-a1"] = { ok: false, status: 401, code: "unauthorized" };
  await page();
  expect(api.signIn).toHaveBeenCalledWith("/aplikacija/student/moji-radovi");
});
