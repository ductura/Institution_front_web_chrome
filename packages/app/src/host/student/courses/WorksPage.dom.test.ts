// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { MyWorksPage } from "./WorksPage";
import { readCourses, type CoursesRead } from "./read";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("stanje=predano"),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("./read", () => ({ serverHistory: vi.fn(), readCourses: vi.fn(), readExtensions: async () => new Map() }));
vi.mock("../action-log/ActionLog", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const course = { id: "c1", name: "Izmišljeni kolegij", academicYear: "2026/2027", assignments: [
  { id: "a1", title: "Esej", dueAt: "2099-01-01T00:00:00Z", noticeFirst: false },
] };
const ready: CoursesRead = { kind: "ready", courses: [course], states: new Map([["a1", "in_progress"]]) };
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  vi.mocked(readCourses).mockReset();
});

async function page(result: CoursesRead, q = "") {
  const host = document.createElement("main");
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  vi.mocked(readCourses).mockResolvedValue(result);
  root = createRoot(host);
  await act(async () => root.render(h(HostContext.Provider, { value },
    h(MyWorksPage, { filter: { q, year: "2026/2027" } }))));
  return host;
}

it("offers one clear link to all works when combined filters have no matches", async () => {
  const host = await page(ready, "Drugi naslov");
  expect(host.querySelector('[role=status]')?.textContent).toContain("Nijedan rad");
  const links = host.querySelectorAll('a[href="/aplikacija/student/moji-radovi"]');
  expect(links).toHaveLength(1);
  expect(links[0]?.textContent).toContain("Poništi odabir (1 rad)");
});

it("distinguishes an empty portfolio from a filter mismatch", async () => {
  const host = await page({ kind: "ready", courses: [], states: null });
  expect(host.textContent).toContain("Još nemate radova.");
  expect(host.textContent).not.toContain("Poništi odabir");
});

it("can retry unavailable states without losing the selection", async () => {
  const host = await page({ kind: "ready", courses: [course], states: null }, "Esej");
  expect(host.querySelector('[role=alert]')?.textContent).toContain("Stanje nekih radova nije dostupno");
  expect(host.textContent).not.toContain("Nijedan rad");
  vi.mocked(readCourses).mockResolvedValue(ready);
  await act(async () => Array.from(host.querySelectorAll("button")).find(b => b.textContent === "Pokušaj ponovno")!.click());
  expect(host.querySelector<HTMLInputElement>('[name=q]')?.value).toBe("Esej");
  expect(host.textContent).toContain("Nijedan rad");
});
