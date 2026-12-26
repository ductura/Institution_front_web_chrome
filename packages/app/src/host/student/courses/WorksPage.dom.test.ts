// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostContext, type HostValue } from "../../context";
import { MyWorksPage } from "./WorksPage";
import { arrangeWorks, type Work } from "./works-list";
import { ReturnContext } from "../../shared/return-state";
import { AppearanceProvider } from "../../settings/display/Appearance";
import { readCourses, type CoursesRead } from "./read";

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("stanje=predano"),
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("./read", () => ({ serverHistory: vi.fn(), readCourses: vi.fn(), readExtensions: async () => new Map() }));
// The page chooses the first work once the returned works are read; the answer stands here, never on the network.
vi.mock("../home/next-read", () => ({ readReturns: async () => new Map() }));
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

it("offers one clear way to all works when combined filters have no matches", async () => {
  const host = await page(ready, "Drugi naslov");
  expect(host.querySelector('[role=status]')?.textContent).toContain("Nijedan rad");
  const resets = [...host.querySelectorAll("button")].filter(b => b.textContent?.startsWith("Poništi odabir"));
  expect(resets).toHaveLength(1);
  expect(resets[0]?.textContent).toBe("Poništi odabir (1 rad)");
  await act(async () => resets[0]!.click());
  expect(host.querySelector("[data-return-row]")?.textContent).toContain("Esej");
  expect(host.querySelector<HTMLInputElement>("input[type=search]")?.value).toBe("");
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
  expect(host.querySelector<HTMLInputElement>("input[type=search]")?.value).toBe("Esej");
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
    ({ item: { assignmentId, title, dueAt, extendedDueAt }, kind: assignmentId === "b" ? "submitted" : "work" }) as unknown as Work;
  const late = item("a", "Analiza", "2099-03-01T00:00:00Z");
  const soon = item("b", "Čitanje", "2099-01-01T00:00:00Z");
  const extended = item("c", "Bilješke", "2099-01-02T00:00:00Z", "2099-04-01T00:00:00Z");

  it("orders by the deadline that counts, the extended one included", () => {
    expect(arrangeWorks([late, soon, extended], "rok", true).map((it) => it.item.assignmentId)).toEqual(["b", "a", "c"]);
  });

  it("orders by title in Croatian order", () => {
    expect(arrangeWorks([soon, late, extended], "naziv", true).map((it) => it.item.title)).toEqual(["Analiza", "Bilješke", "Čitanje"]);
  });

  it("leaves submitted works out only when they are hidden", () => {
    expect(arrangeWorks([late, soon], "rok", false).map((it) => it.item.assignmentId)).toEqual(["a"]);
  });
});

/** What the page narrows by: the search, the year and the pressed view. */
const chosen = (host: HTMLElement) => ({
  q: host.querySelector<HTMLInputElement>("input[type=search]")!.value,
  godina: host.querySelector<HTMLSelectElement>("[name=godina]")!.value,
  stanje: host.querySelector('[aria-label="Radovi po stanju"] [aria-pressed=true]')!.firstChild!.textContent,
});
const press = (host: HTMLElement, start: string) => act(async () => [...host.querySelectorAll("button")].find(b => b.textContent?.startsWith(start))!.click());

it("can remove a blocking state without clearing the query and year", async () => {
  const host = await page(ready, "Esej");
  expect(host.textContent).toContain("Sva stanja (1 rad)");
  await press(host, "Sva stanja");
  expect(chosen(host)).toEqual({ q: "Esej", godina: "2026/2027", stanje: "Svi" });
  expect(host.querySelector("[data-return-row]")?.textContent).toContain("Esej");
});

it("can broaden the year and keep the submitted filter and query", async () => {
  const host = await page({ kind: "ready", courses: [{ ...course, academicYear: "2025/2026" }],
    states: new Map([["a1", "submitted"]]) }, "Esej");
  await press(host, "Sve akademske godine");
  expect(chosen(host)).toEqual({ q: "Esej", godina: "", stanje: "Predano" });
  expect(host.querySelector("[data-return-row]")?.textContent).toContain("Esej");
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
    expect(host.querySelector("#archive-hint")?.textContent).toContain("izvoz za portfelj");
  });

  it.each(["denied", "signedOut", "unavailable"] as const)("preserves the %s state", async kind => {
    const host = await page({ kind });
    expect(host.querySelector(selector)).toBeNull();
  });
});

it("keeps the query, the year and the view while the display choices fold, and says the year on the closed line", async () => {
  const host = await page(ready, "Esej");
  const toggle = host.querySelector<HTMLButtonElement>('[aria-controls="radovi-prikaz"]')!;
  const choices = host.querySelector<HTMLElement>("#radovi-prikaz")!;
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(choices.hidden).toBe(true);
  expect(toggle.textContent).toContain("Po statusu, po roku, 2026./27.");
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(choices.hidden).toBe(false);
  await press(host, "Za predati");
  expect(host.querySelector("[data-return-row]")?.textContent).toContain("Esej");
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(chosen(host)).toEqual({ q: "Esej", godina: "2026/2027", stanje: "Za predati" });
});

it("shows the chosen work beside the list with one main button, and follows the arrow keys", async () => {
  const second = { ...course.assignments[0]!, id: "a2", title: "Seminar", dueAt: "2099-02-01T00:00:00Z" };
  const host = await page({ kind: "ready", courses: [{ ...course, assignments: [...course.assignments, second] }],
    states: new Map([["a1", "submitted"], ["a2", "submitted"]]), submitted: new Map([["a1", { submittedAt: "2098-12-30T10:00:00Z", afterDeadline: true }]]) });
  document.body.append(host);
  const panel = () => host.querySelector<HTMLElement>('section[aria-label="Odabrani rad"]')!;
  expect(panel().querySelector("h2")?.textContent).toBe("Esej");
  expect(panel().textContent).toContain("30. prosinca 2098. u 11:00, nakon roka");
  expect(panel().querySelector('a[aria-label="Otvori potvrdu: Esej"]')?.getAttribute("href")).toBe("/aplikacija/student/radni-prostor/a1/predaja/potvrda");
  const row = host.querySelector<HTMLButtonElement>("#radovi-a1")!;
  expect(row.getAttribute("aria-expanded")).toBe("true");
  await act(async () => { row.focus(); row.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); });
  expect(panel().querySelector("h2")?.textContent).toBe("Seminar");
  expect(document.activeElement?.id).toBe("radovi-a2");
  host.remove();
});

const two: CoursesRead = { kind: "ready", states: new Map([["a1", "in_progress"], ["a2", "in_progress"]]), courses: [course,
  { id: "c2", name: "Drugi kolegij", academicYear: "2026/2027", assignments: [{ id: "a2", title: "Prikaz knjige", dueAt: "2099-02-01T00:00:00Z", noticeFirst: false }] }] };

async function choose(host: HTMLElement, name: string, value: string) {
  await act(async () => {
    const select = host.querySelector<HTMLSelectElement>(`select[name=${name}]`)!;
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
const listed = (host: HTMLElement) => [...host.querySelectorAll("li[data-return-row] strong")].map((one) => one.textContent);

it("narrows by course, and by the student's own tag which the search also finds", async () => {
  localStorage.clear();
  const host = await page(two);
  document.body.append(host);
  await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Svi"))!.click());
  await choose(host, "kolegij", "Drugi kolegij");
  expect(listed(host)).toEqual(["Prikaz knjige"]);
  expect(host.querySelector("select[name=oznaka]")).toBeNull();
  // The field is not there until it is asked for, and then it has the keyboard.
  expect(host.querySelector('input[aria-label="Nova oznaka"]')).toBeNull();
  await act(async () => [...host.querySelectorAll("button")].find((b) => b.textContent === "Dodaj oznaku")!.click());
  let field = host.querySelector<HTMLInputElement>('input[aria-label="Nova oznaka"]')!;
  expect(document.activeElement).toBe(field);
  await act(async () => field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
  expect(document.activeElement?.textContent).toBe("Dodaj oznaku");
  await act(async () => (document.activeElement as HTMLElement).click());
  field = host.querySelector<HTMLInputElement>('input[aria-label="Nova oznaka"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "za obranu");
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => field.form!.requestSubmit());
  await choose(host, "kolegij", "");
  await choose(host, "oznaka", "za obranu");
  expect(listed(host)).toEqual(["Prikaz knjige"]);
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Ukloni oznaku za obranu"]')!.click());
  expect(listed(host)).toHaveLength(2);
  host.remove();
  localStorage.clear();
});
