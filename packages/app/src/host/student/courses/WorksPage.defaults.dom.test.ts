// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { readReturns } from "../home/next-read";
import { MyWorksPage } from "./WorksPage";
import { readCourses, type CoursesRead } from "./read";

const defaults = vi.hoisted(() => ({ sort: "rok", completed: true }));
vi.mock("../../settings/views/use-view-defaults", () => ({
  useViewDefaults: () => ({ worksSort: { effective: defaults.sort }, showCompleted: { value: defaults.completed } }),
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(""), useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../home/next-read", () => ({ readReturns: vi.fn(async () => null) }));
vi.mock("./read", () => ({ serverHistory: vi.fn(), readCourses: vi.fn(), readExtensions: async () => new Map() }));
vi.mock("../action-log/ActionLog", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const course = { id: "c1", name: "Ogledni kolegij", academicYear: "2026/2027", assignments: [
  { id: "a1", title: "Zadnji esej", dueAt: "2099-01-01T00:00:00Z", noticeFirst: false },
  { id: "a2", title: "Prvi esej", dueAt: "2099-02-01T00:00:00Z", noticeFirst: false },
  { id: "a3", title: "Predani esej", dueAt: "2099-03-01T00:00:00Z", noticeFirst: false },
] };
const ready: Extract<CoursesRead, { kind: "ready" }> = { kind: "ready", courses: [course], states: new Map([["a1", "in_progress"], ["a2", "in_progress"], ["a3", "submitted"]]) };
let root: Root;
afterEach(() => { act(() => root.unmount()); vi.mocked(readCourses).mockReset(); });

async function page(result: CoursesRead = ready) {
  const host = document.createElement("main");
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  vi.mocked(readCourses).mockResolvedValue(result);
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

it("keeps an active revision in the due order with completed work hidden and links its earlier receipt", async () => {
  defaults.sort = "rok"; defaults.completed = false;
  vi.mocked(readReturns).mockResolvedValueOnce(new Map([["a3", {
    createdAt: "2098-12-01T10:00:00Z", dueAt: "2099-01-15T10:00:00Z",
  }]]));
  const host = await page({ ...ready, submitted: new Map([["a3", { submittedAt: "2098-11-30T10:00:00Z", afterDeadline: false }]]) });
  expect(order(host)).toEqual(["Zadnji esej", "Predani esej", "Prvi esej"]);
  expect(host.querySelector('a[href="/aplikacija/student/radni-prostor/a3"]')?.textContent).toContain("Nastavi doradu");
  expect(host.querySelector('a[href="/aplikacija/student/radni-prostor/a3/predaja/potvrda"]')?.textContent).toContain("Prethodna predaja");
});

it("reveals hidden submitted works in place without reloading the list", async () => {
  defaults.sort = "rok"; defaults.completed = false;
  const host = await page();
  const button = Array.from(host.querySelectorAll("button")).find(b => b.textContent === "Uključi predane radove");
  expect(button).toBeDefined();
  await act(async () => button!.click());
  expect(order(host)).toEqual(["Zadnji esej", "Prvi esej", "Predani esej"]);
  expect(host.textContent).not.toContain("Uključi predane radove");
  expect(vi.mocked(readCourses)).toHaveBeenCalledTimes(1);
});
