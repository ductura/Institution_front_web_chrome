// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { MyWorksPage, arrangeWorks } from "./WorksPage";
import { ReturnContext } from "../../shared/return-state";
import { AppearanceProvider } from "../../settings/display/Appearance";
import { readCourses, type CoursesRead } from "./read";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("stanje=predano"),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("./read", () => ({ serverHistory: vi.fn(), readCourses: vi.fn(), readExtensions: async () => new Map() }));
vi.mock("../action-log/ActionLog", () => ({ default: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const course = { id: "c1", name: "Ogledni kolegij", academicYear: "2026/2027", assignments: [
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

vi.mock("../my-numbers/MyNumbers", () => ({ useMyNumbers: () => ({ view: null }), NumbersStatus: () => null }));
vi.mock("../course-stages/CourseStages", () => ({ useCourseStages: () => ({ view: null }), StagesStatus: () => null }));

it("restores the selected work on Back in Focus, even after reordering", async () => {
  const host = document.createElement("main");
  const value = { base: "/aplikacija", page: { path: "/student/moji-radovi" }, role: "student" } as unknown as HostValue;
  const visits = new Map();
  const previous = history.state;
  const first = course.assignments[0]!;
  const second = { ...first, id: "a2", title: "Seminar" };
  const third = { ...first, id: "a3", title: "Projekt" };
  const draw = async (assignments: typeof course.assignments) => {
    vi.mocked(readCourses).mockResolvedValue({ kind: "ready", courses: [{ ...course, assignments }],
      states: new Map(assignments.map(a => [a.id, "submitted" as const])) });
    await act(async () => root.render(h(ReturnContext.Provider, { value: visits },
      h(AppearanceProvider, { children: h(HostContext.Provider, { value },
        h(MyWorksPage, { filter: { q: "", year: "2026/2027" } })) }))));
  };
  root = createRoot(host);
  localStorage.setItem("ductura.appearance.v1", JSON.stringify({ look: "Focus" }));
  try {
    await draw([first, second, third]);
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Sljedeće"]')!.click());
    expect(host.textContent).toContain("Seminar");
    await act(async () => root.render(null));
    await draw([first, third, second]);
    expect(host.textContent).toContain("Seminar");
    expect(host.textContent).toContain("3 od 3");
    await act(async () => root.render(null));
    await draw([first, third]);
    expect(host.textContent).toContain("1 od 2");
    expect(host.textContent).toContain("Esej");
  } finally {
    localStorage.removeItem("ductura.appearance.v1");
    history.replaceState(previous, "");
  }
});

describe("arrangeWorks (DIZ-POPISI-KONTROLE)", () => {
  const item = (assignmentId: string, title: string, dueAt: string, extendedDueAt: string | null = null) =>
    ({ assignmentId, title, dueAt, extendedDueAt }) as Parameters<typeof arrangeWorks>[0][number];
  const late = item("a", "Analiza", "2099-03-01T00:00:00Z");
  const soon = item("b", "Čitanje", "2099-01-01T00:00:00Z");
  const extended = item("c", "Bilješke", "2099-01-02T00:00:00Z", "2099-04-01T00:00:00Z");
  const kind = (it: { assignmentId: string }) => (it.assignmentId === "b" ? "submitted" : "work") as never;

  it("orders by the deadline that counts, the extended one included", () => {
    expect(arrangeWorks([late, soon, extended], "rok", true, kind).map((it) => it.assignmentId)).toEqual(["b", "a", "c"]);
  });

  it("orders by title in Croatian order", () => {
    expect(arrangeWorks([soon, late, extended], "naziv", true, kind).map((it) => it.title)).toEqual(["Analiza", "Bilješke", "Čitanje"]);
  });

  it("leaves submitted works out only when they are hidden", () => {
    expect(arrangeWorks([late, soon], "rok", false, kind).map((it) => it.assignmentId)).toEqual(["a"]);
  });
});

it("can remove a blocking state without clearing the query and year", async () => {
  const host = await page(ready, "Esej");
  const link = Array.from(host.querySelectorAll("a")).find(a => a.textContent?.startsWith("Sva stanja"));
  expect(link?.getAttribute("href")).toBe("/aplikacija/student/moji-radovi?q=Esej&godina=2026%2F2027");
  expect(link?.textContent).toContain("1 rad");
});

it("can broaden the year and keep the submitted filter and query", async () => {
  const host = await page({ kind: "ready", courses: [{ ...course, academicYear: "2025/2026" }],
    states: new Map([["a1", "submitted"]]) }, "Esej");
  const link = Array.from(host.querySelectorAll("a")).find(a => a.textContent?.startsWith("Sve akademske godine"));
  expect(link?.getAttribute("href")).toBe("/aplikacija/student/moji-radovi?q=Esej&stanje=predano");
});

describe("archive on Moji radovi", () => {
  const selector = 'a[href="/aplikacija/student/moji-zadaci/arhiva"]';
  it.each([
    { kind: "ready", courses: [], states: null },
    ready,
    { ...ready, states: new Map([["a1", "submitted"]]) },
  ] satisfies CoursesRead[])("keeps a single direct route independent of current matches", async result => {
    const host = await page(result);
    const links = host.querySelectorAll(selector);
    expect(links).toHaveLength(1);
    expect(links[0]?.textContent).toContain("Moja arhiva");
    expect(links[0]?.closest("form")).toBeNull();
    expect(host.querySelector("#archive-hint")?.textContent).toContain("izvoz za portfelj");
  });

  it.each(["denied", "signedOut", "unavailable"] as const)("preserves the %s state", async kind => {
    const host = await page({ kind });
    expect(host.querySelector(selector)).toBeNull();
  });
});

it("keeps the query and selected criteria in the GET request after folding", async () => {
  const host = await page(ready, "Esej");
  const form = host.querySelector<HTMLFormElement>("form[role=search]")!;
  const toggle = form.querySelector<HTMLButtonElement>('[aria-controls="work-filters"]')!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(toggle.textContent).toContain("2026./27. · Predano");
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  const state = form.querySelector<HTMLSelectElement>('[name=stanje]')!;
  await act(async () => {
    state.value = "zapredati";
    state.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(toggle.textContent).toContain("2026./27. · Za predati");
  expect(Object.fromEntries(new FormData(form))).toEqual({ q: "Esej", godina: "2026/2027", stanje: "zapredati" });
});
