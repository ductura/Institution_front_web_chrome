// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { MyWorksPage } from "./WorksPage";
import { readCourses, type CoursesRead } from "./read";

const defaults = vi.hoisted(() => ({ sort: "rok", completed: true }));
vi.mock("../../settings/views/use-view-defaults", () => ({
  useViewDefaults: () => ({ worksSort: { effective: defaults.sort }, showCompleted: { value: defaults.completed } }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(""), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("./read", () => ({ serverHistory: vi.fn(), readCourses: vi.fn(), readExtensions: async () => new Map() }));
vi.mock("../action-log/ActionLog", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const course = { id: "c1", name: "Ogledni kolegij", academicYear: "2026/2027", assignments: [
  { id: "a1", title: "Zadnji esej", dueAt: "2099-01-01T00:00:00Z", noticeFirst: false },
  { id: "a2", title: "Prvi esej", dueAt: "2099-02-01T00:00:00Z", noticeFirst: false },
  { id: "a3", title: "Predani esej", dueAt: "2099-03-01T00:00:00Z", noticeFirst: false },
] };
const ready: CoursesRead = { kind: "ready", courses: [course], states: new Map([["a1", "in_progress"], ["a2", "in_progress"], ["a3", "submitted"]]) };
let root: Root;
afterEach(() => { act(() => root.unmount()); vi.mocked(readCourses).mockReset(); });

async function page() {
  const host = document.createElement("main");
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  vi.mocked(readCourses).mockResolvedValue(ready);
  root = createRoot(host);
  await act(async () => root.render(h(HostContext.Provider, { value }, h(MyWorksPage, { filter: { q: "", year: "2026/2027" } }))));
  return host;
}
const order = (host: HTMLElement) => ["Zadnji esej", "Prvi esej", "Predani esej"].map((t) => [t, host.textContent?.indexOf(t) ?? -1] as const)
  .filter(([, at]) => at >= 0).sort((a, b) => a[1] - b[1]).map(([t]) => t);

it("opens in the person's default order and shows submitted works by default", async () => {
  defaults.sort = "naziv"; defaults.completed = true;
  const host = await page();
  expect(order(host)).toEqual(["Prvi esej", "Zadnji esej", "Predani esej"]); // by title; submitted works sit in their own group
});

it("hides submitted works when the default says so, and a sort this list lacks falls back to the due date", async () => {
  defaults.sort = "izmjena"; defaults.completed = false;
  const host = await page();
  expect(order(host)).toEqual(["Zadnji esej", "Prvi esej"]);
});
