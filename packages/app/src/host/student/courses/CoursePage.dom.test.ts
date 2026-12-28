// @vitest-environment jsdom
// KOL-WEB-STRANICA: the course page draws what student.course.get gives and leaves out every null, and has the
// shared states. Invented data only.
import axe from "axe-core";
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const { returns, assignments, history, course, literature, weekly, announcements, syllabus, works, slots } = vi.hoisted(() => ({ returns: vi.fn(), assignments: vi.fn(), history: vi.fn(), course: vi.fn(), literature: vi.fn(), weekly: vi.fn(), announcements: vi.fn(), syllabus: vi.fn(), works: vi.fn(), slots: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (id: string, input: unknown) => (id === "notifications.returned-for-revision.list.get" ? returns(input) : id === "student.assignments.get" ? assignments(input) : id === "student.submission-history.get" ? history(input) : id === "student.course.get" ? course(input) : id === "student.course-literature.get" ? literature(input) : id === "student.course-weekly-plan.get" ? weekly(input) : id === "student.course-announcements.get" ? announcements(input) : id === "student.course-syllabus.get" ? syllabus(input) : id === "student-work.works.get" ? works(input) : id === "work.consultation-slot-details.get" ? slots(input) : { ok: false, status: 500 }),
  goToSignIn: () => undefined,
}));
import { HostContext, type HostValue } from "../../context";
import { CoursePage } from "./CoursePage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/student/moji-kolegiji/x" }, role: "student" } as unknown as HostValue;
const ID = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d61";
const T1 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d71";
const T2 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d72";
const links = { syllabus: null, merlin: null, studomat: null, examTerms: null };
const bare = { courseId: ID, name: "Uvod u oglednu povijest", academicYear: "2026/2027", ects: null, semester: null, status: null, holder: null, hours: [], links, source: null, retrievedAt: null };
const full = {
  ...bare, ects: 5.5, semester: "winter", status: "mandatory", holder: "Ogledna Nastavnica",
  hours: [{ form: "P", hours: 30 }, { form: "S", hours: 15 }],
  links: { ...links, merlin: "https://merlin.example.invalid/kolegij" },
  source: "isvu_public", retrievedAt: "2026-10-01T08:00:00.000Z",
};
const T3 = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d73";
const task = (assignmentId: string, title: string, workState: string, dueAt = "2099-01-10T22:59:00.000Z") => ({ assignmentId, title, courseId: ID, courseName: bare.name, opensAt: "2026-10-01T08:00:00.000Z", dueAt, workState });
const rules = {
  elements: [
    { name: "Prvi kolokvij", points: 30, sharePercent: null, threshold: { value: 15, unit: "points" }, week: 7, date: "2026-11-13" },
    { name: "Esej", points: 20, sharePercent: null, threshold: null, week: null, date: null },
  ],
  passThreshold: { value: 50, unit: "percent" },
  signatureCondition: "Predan esej.", examCondition: null, partialValidity: null,
  gradeScale: [{ grade: "5", minPoints: 44 }, { grade: "2", minPoints: 25 }],
  enteredByRole: "holder", enteredAt: "2026-10-03T08:00:00.000Z",
};

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; returns.mockReset(); assignments.mockReset(); history.mockReset(); course.mockReset(); literature.mockReset(); weekly.mockReset(); announcements.mockReset(); syllabus.mockReset(); works.mockReset(); slots.mockReset(); localStorage.clear(); });

async function page(answer: unknown) {
  course.mockResolvedValue(answer);
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(CoursePage, { courseId: ID }))); });
  return host;
}
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const violations = async (host: HTMLElement) => (await axe.run(host, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

describe("Stranica kolegija", () => {
  it("keeps a returned work actionable without falling back to its original due date or counting it as done", async () => {
    const host = await page(ok({ course: bare, assignments: [task(T1, "Esej", "returned", "2020-03-02T10:00:00.000Z")], passingRules: null }));
    expect(host.textContent).toContain("Predano 0 od 1");
    expect(host.textContent).toContain("Vraćeno na doradu");
    expect(host.textContent).not.toContain("Rok je prošao");
    expect(host.textContent).not.toContain("2020");
    expect(host.querySelector("#odabrani-zadatak time")).toBeNull();
    expect(await violations(host)).toEqual([]);
    expect(host.querySelector('a[aria-label="Nastavi doradu: Esej"]')?.getAttribute("href")).toBe(`/aplikacija/student/radni-prostor/${T1}`);
    expect(host.querySelector('button[aria-label^="Zahtjev za produljenje"]')).toBeNull();
  });

  it("shows each actionable work once, orders by its live deadline and refreshes without reading again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-10T09:00:00.000Z"));
      const today = "2026-11-10T12:00:00.000Z";
      const tomorrow = "2026-11-11T09:00:00.000Z";
      returns.mockResolvedValue(ok({ notifications: [{
        id: ID, targetId: T1, documentId: "primjer", comment: "Dopunite uvod.",
        revisionDueAt: tomorrow, createdAt: "2026-11-09T12:00:00.000Z", readAt: null,
      }], nextBefore: null }));
      const host = await page(ok({ course: bare, passingRules: null, assignments: [
        task(T1, "Dorada eseja", "returned", "2026-11-07T10:00:00.000Z"),
        task(T2, "Prikaz knjige", "in_progress", today),
        task(T3, "Gotov rad", "submitted", today),
      ] }));
      const rows = () => Array.from(host.querySelectorAll('ul[aria-label="Moji zadaci"] li')).map((li) => li.textContent);
      // The leaf (day), the title, the state and the time left; a submitted work follows the open ones.
      expect(rows()).toEqual([
        expect.stringMatching(/^10\..*Prikaz knjige.*danas$/u), expect.stringMatching(/^11\..*Dorada eseja.*sutra$/u), expect.stringMatching(/Gotov rad.*Predano$/u),
      ]);
      const panel = () => host.querySelector("#odabrani-zadatak")!;
      // A returned work is the next step, as on "Moji zadaci"; only the deadline of its revision is said.
      expect(panel().querySelector("h2")?.textContent).toBe("Dorada eseja");
      expect(panel().querySelector("time")?.getAttribute("datetime")).toBe(tomorrow);
      expect(panel().textContent).not.toContain("7. 11.");
      await act(async () => host.querySelector<HTMLButtonElement>(`#zadatak-${T2}`)!.click());
      expect(panel().querySelector("h2")?.textContent).toBe("Prikaz knjige");
      expect(panel().querySelector(`a[href="/aplikacija/student/radni-prostor/${T2}"]`)).not.toBeNull();
      vi.setSystemTime(new Date("2026-11-10T13:00:00.000Z"));
      await act(async () => { window.dispatchEvent(new Event("focus")); });
      expect(rows()[0]).toMatch(/Prikaz knjige.*rok je prošao$/u);
      expect(course).toHaveBeenCalledTimes(1);
      expect(returns).toHaveBeenCalledTimes(1);
      expect(weekly).toHaveBeenCalledTimes(1);
    } finally { vi.useRealTimers(); }
  });

  it("says when a task opens instead of counting its days, and opens the page on one that can be worked on", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-11-10T09:00:00.000Z"));
      const host = await page(ok({ course: bare, passingRules: null, assignments: [
        { ...task(T1, "Prvi", "not_started", "2026-11-11T10:00:00.000Z"), opensAt: "2026-11-11T09:00:00.000Z" },
        task(T3, "Treći", "not_started", "2026-11-13T09:00:01.000Z"),
      ] }));
      expect(host.querySelector(`#zadatak-${T1}`)?.textContent).toContain("Otvara se 11. 11. u 10:00");
      expect(host.querySelector(`#zadatak-${T3}`)?.textContent).not.toContain("Otvara se");
      expect(host.querySelector("#odabrani-zadatak h2")?.textContent).toBe("Treći");
      expect(returns).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });

  it("moves the choice with the arrows and keeps one main action for the chosen task", async () => {
    const host = await page(ok({ course: bare, passingRules: null, assignments: [task(T1, "Prvi", "in_progress"), task(T2, "Drugi", "submitted")] }));
    const first = host.querySelector<HTMLButtonElement>(`#zadatak-${T1}`)!;
    expect(first.getAttribute("aria-expanded")).toBe("true");
    first.focus();
    await act(async () => { first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); });
    expect(document.activeElement?.id).toBe(`zadatak-${T2}`);
    expect(first.getAttribute("aria-expanded")).toBe("false");
    expect(Array.from(host.querySelectorAll('#odabrani-zadatak a[aria-label]')).map((a) => a.getAttribute("href"))).toEqual([`/aplikacija/student/radni-prostor/${T2}/predaja/potvrda`]);
    expect(await violations(host)).toEqual([]);
  });

  const previousTask = "00000000-0000-4000-8000-0000000000a1";
  async function expand(noticeFirst: boolean, vector: string) {
    assignments.mockResolvedValue(ok({ courses: [{ id: ID, assignments: [{ id: previousTask, noticeFirst }] }] }));
    const answer = vectors.find(v => v.route === "student.submission-history.get" && v.name === vector)!;
    history.mockResolvedValue(ok(answer.response.body));
    const host = await page(ok({ course: bare, assignments: [task(previousTask, "Esej", "returned"), task(T2, "Drugi", "in_progress")], passingRules: null }));
    expect(assignments).not.toHaveBeenCalled();
    expect(history).not.toHaveBeenCalled();
    const buttons = host.querySelectorAll<HTMLButtonElement>('button[aria-label^="Prethodna predaja"]');
    expect(buttons).toHaveLength(1);
    await act(async () => buttons[0]!.click());
    return host;
  }

  it("opens a bound historical receipt on demand without linking to a live submission", async () => {
    const host = await expand(false, "team-history");
    expect(history).toHaveBeenCalledTimes(1);
    expect(history).toHaveBeenCalledWith({ params: { assignmentId: previousTask }, query: undefined, body: undefined });
    expect(host.querySelector('a[href^="/aplikacija/provjera#r=5b0c3e2a-7d14-4f6b-9a8e-1c2d3e4f5a01&o="]')?.textContent).toBe("Provjera potvrde");
    expect(host.textContent).not.toMatch(/[0-9a-f]{64}/u);
    expect(host.textContent).toContain("Vrijeme predaje");
    expect(host.querySelector('a[href$="/predaja/potvrda"]')).toBeNull();
    expect(await violations(host)).toEqual([]);
  });

  it("keeps instructions ahead of history when a notice awaits acknowledgement", async () => {
    const host = await expand(true, "team-history");
    expect(history).not.toHaveBeenCalled();
    expect(host.querySelector(`a[href="/aplikacija/student/zadatak/${previousTask}"]`)?.textContent).toBe("Pročitaj upute");
  });

  it("never substitutes a withdrawn receipt when the newest attempt has no receipt", async () => {
    const host = await expand(false, "history");
    expect(host.textContent).toContain("Pokušaj ponovno");
    expect(host.querySelector('a[href*="/provjera"]')).toBeNull();
  });

  it("shows the semester under the title and the course facts with their source beside the content", async () => {
    const host = await page(ok({ course: full, assignments: [], passingRules: null }));
    expect(host.querySelector("header")?.textContent).toContain("Zimski semestar, 2026./27.");
    const facts = host.querySelector('section[aria-label="Osnovni podaci"]')!;
    expect(facts.querySelector("dl")?.textContent).toContain(full.holder);
    expect(facts.textContent).toContain("Osnovni podaci iz ISVU-a");
    expect(await violations(host)).toEqual([]);
    expect(course).toHaveBeenCalledTimes(1);
  });

  it("jumps between weeks with usable materials without fetching another plan", async () => {
    const week = { title: null, startsOn: null, note: null, assignments: [] };
    const source = { kind: "literature", title: "Članak", fileName: null, mediaType: null,
      byteSize: null, url: "https://primjer.invalid/rad", addedAt: "2026-12-01T10:00:00.000Z" };
    weekly.mockResolvedValue(ok({courseId: ID, weeks: [
      { ...week, weekNumber: 5, materials: [{ ...source, materialId: T3 }] },
      { ...week, weekNumber: 1, materials: [] },
      { ...week, weekNumber: 2, materials: [{ ...source, materialId: T2 }] },
    ]}));
    const host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    const jump = host.querySelector<HTMLAnchorElement>('nav a[href="#kolegij-materijali"]')!;
    expect(jump.textContent).toBe("Materijali");
    const first = host.querySelector<HTMLElement>(jump.hash)!;
    first.focus();
    expect(document.activeElement).toBe(first);
    expect(first.closest("[data-week]")?.getAttribute("data-week")).toBe("2");
    const next = host.querySelector<HTMLAnchorElement>('a[href="#kolegij-materijali-5"]')!;
    expect(next.getAttribute("aria-label")).toBe("Materijali, 5. tjedan");
    expect(host.querySelector(next.hash)?.closest("[data-week]")?.getAttribute("data-week")).toBe("5");
    // The ruler above the plan holds the way to every week with materials, and none to a week without.
    const ruler = host.querySelector('nav[aria-label="Materijali"]')!;
    expect(Array.from(ruler.querySelectorAll("a")).map((a) => a.getAttribute("href")).sort()).toEqual(["#kolegij-materijali", "#kolegij-materijali-5"]);
    expect(weekly).toHaveBeenCalledTimes(1);
    expect(await violations(host)).toEqual([]);
  });

  it("offers keyboard destinations only for available course sections", async () => {
    const host = await page(ok({ course: full, assignments: [task(T1, "Esej", "in_progress")], passingRules: null }));
    const jumps = Array.from(host.querySelectorAll<HTMLAnchorElement>('nav a[href^="#kolegij-"]'));
    expect(jumps.map((link) => link.textContent)).toEqual(["Moji zadaci", "Nastavnici i konzultacije", "Poveznice"]);
    for (const link of jumps) {
      const target = host.querySelector<HTMLElement>(link.hash);
      expect(target?.textContent).toBe(link.textContent);
      target?.focus();
      expect(document.activeElement).toBe(target);
    }
  });

  it("draws the weekly plan of the course under its tasks, read for this course only (NF-KOL-TJEDNI-WEB)", async () => {
    weekly.mockResolvedValue({ ok: true, status: 200, body: { courseId: ID, weeks: [{ weekNumber: 1, title: "Uvod", startsOn: null, note: null, materials: [], assignments: [] }] } });
    const host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    expect(weekly).toHaveBeenCalledWith({ params: { courseId: ID }, query: undefined, body: undefined });
    expect(host.querySelector('a[href="#kolegij-materijali"]')).toBeNull();
    expect(host.querySelector('nav a[href="#kolegij-tjedni-plan"]')?.textContent).toBe("Tjedni plan nastave");
    const target = host.querySelector<HTMLElement>("#kolegij-tjedni-plan")!;
    target.focus();
    expect(document.activeElement).toBe(target);
    expect(host.querySelector('[data-testid="tjedni-plan"][data-role="student"]')).not.toBeNull();
    expect(host.textContent).toContain("1. tjedan: Uvod");
    expect(host.querySelector("button[aria-label^='Uredi']")).toBeNull();
  });

  it("links published weeks to the student's own assignment actions without guessing missing tasks or revision dates", async () => {
    const dueAt = "2024-01-01T10:00:00.000Z";
    weekly.mockResolvedValue(ok({courseId: ID, weeks: [{weekNumber: 1, title: "Uvod", startsOn: null, note: null, materials: [],
      assignments: [{assignmentId: T1, title: "Esej", dueAt}, {assignmentId: T2, title: "Prikaz", dueAt},
        {assignmentId: T3, title: "Nepovezan zadatak", dueAt}] }]}));
    const host = await page(ok({course: bare, assignments: [task(T1, "Esej", "returned"), task(T2, "Prikaz", "submitted")], passingRules: null}));
    const links = Array.from(host.querySelectorAll('[data-testid="tjedan"] a'));
    expect(links.map(a => a.getAttribute("href"))).toEqual([
      `/aplikacija/student/radni-prostor/${T1}`, `/aplikacija/student/radni-prostor/${T2}/predaja/potvrda`,
    ]);
    expect(links[0]?.parentElement?.textContent).toContain("vraćeno na doradu");
    expect(links[0]?.parentElement?.textContent).not.toContain("2024");
    expect(host.querySelector('[data-testid="tjedan"]')?.textContent).toContain("Nepovezan zadatak");
    expect(weekly).toHaveBeenCalledTimes(1);
    expect(await violations(host)).toEqual([]);
  });

  it("skips empty weekly plans and syllabus links, keeping other materials accessible without assignments", async () => {
    weekly.mockResolvedValue(ok({ courseId: ID, weeks: [] }));
    const host = await page(ok({ course: full, assignments: [], passingRules: null }));
    expect(Array.from(host.querySelectorAll('nav a[href^="#kolegij-"]')).map(a => a.getAttribute("href")))
      .toEqual(["#kolegij-nastavnici", "#kolegij-vise"]);
  });

  it("draws the syllabus of the course, read for this course only (NF-KOL-SILABUS-WEB)", async () => {
    syllabus.mockResolvedValue({ ok: true, status: 200, body: { courseId: ID, syllabus: { summary: "Ogledni sažetak silabusa.", outcomes: [], units: [], gradingNote: null, source: "teacher", enteredByRole: "holder", enteredAt: "2026-12-01T10:00:00.000Z" } } });
    const host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    expect(syllabus).toHaveBeenCalledWith({ params: { courseId: ID }, query: undefined, body: undefined });
    expect(host.querySelector('nav a[href="#kolegij-silabus"]')?.textContent).toBe("Silabus");
    const target = host.querySelector<HTMLElement>("#kolegij-silabus")!;
    target.focus();
    expect(document.activeElement).toBe(target);
    expect(host.querySelector('[data-testid="silabus"]')?.textContent).toContain("Ogledni sažetak silabusa.");
  });

  it("offers the extension request with a task still open, never with a submitted one (NF-S-PRODULJ-WEB)", async () => {
    const host = await page(ok({ course: bare, assignments: [task(T1, "Ogledni esej", "in_progress"), task(T2, "Ogledni sažetak", "submitted")], passingRules: null }));
    expect(host.querySelectorAll('#odabrani-zadatak [data-testid="produljenje-panel"][data-kind="extension"]')).toHaveLength(1);
    await act(async () => host.querySelector<HTMLButtonElement>(`#zadatak-${T2}`)!.click());
    expect(host.querySelector("#odabrani-zadatak h2")?.textContent).toBe("Ogledni sažetak");
    expect(host.querySelector('[data-testid="produljenje-panel"]')).toBeNull();
  });

  it("asks for a late submission, not an extension, once the deadline has passed (ARH-E1)", async () => {
    const host = await page(ok({ course: bare, assignments: [task(T1, "Ogledni esej", "in_progress", "2020-03-02T10:00:00.000Z")], passingRules: null }));
    const panel = host.querySelector('[data-testid="produljenje-panel"]');
    expect(panel?.getAttribute("data-kind")).toBe("late_exception");
    expect(panel?.textContent).not.toContain("Zatraži produljenje");
  });

  it("draws the header, the tasks, the rules and the links of a full answer", async () => {
    const host = await page(ok({ course: full, assignments: [task(T1, "Ogledni esej", "in_progress"), task(T2, "Ogledni sažetak", "submitted"), task(T3, "Ogledni prikaz", "not_started", "2020-03-02T10:00:00.000Z")], passingRules: rules }));
    expect(course).toHaveBeenCalledWith({ params: { courseId: ID }, query: undefined, body: undefined });
    expect(host.querySelector("h1")?.textContent).toBe(bare.name);
    await act(async () => host.querySelector<HTMLButtonElement>(`#zadatak-${T1}`)!.click());
    const text = host.textContent ?? "";
    for (const s of ["2026./27.", "Zimski semestar", "5,5", "Obvezni", "Ogledna Nastavnica", "30 P, 15 S", "Osnovni podaci iz ISVU-a", "Predano 1 od 3", "rok je prošao", "Nastavi pisati", "Kako se polaže", "7. tjedan", "nema", "50 % za prolaz", "Predan esej.", "izvrstan", "dovoljan", "Izvor: nositelj kolegija"]) expect(text).toContain(s);
    // One table; a column none of the elements fills (here the share) is left out.
    const table = host.querySelector("table")!;
    expect(table.querySelector("caption")?.textContent).toContain("Elementi provjere");
    expect(Array.from(table.querySelectorAll("thead th")).map((th) => th.textContent)).toEqual(["Element", "Bodovi", "Prag", "Kada"]);
    expect(Array.from(table.querySelectorAll("tbody tr")).map((tr) => Array.from(tr.querySelectorAll("td")).map((td) => td.lastChild?.textContent))).toEqual([
      ["30", "15", "7. tjedan, 13. 11."], ["20", "nema", "Nije navedeno"],
    ]);
    expect(host.textContent).toContain("Ukupno 50, 50 % za prolaz");
    expect(host.querySelector("[data-appearance-element=course-points]")?.textContent).toContain("Ukupno 50");
    expect(host.querySelector("[data-appearance-element=course-grades]")?.textContent).toContain("izvrstan");
    expect(host.querySelector("[data-appearance-element=assignment-deadline]")).not.toBeNull();
    expect(host.querySelector(`a[href="/aplikacija/student/radni-prostor/${T1}"]`)).not.toBeNull();
    const merlin = host.querySelector('a[href="https://merlin.example.invalid/kolegij"]');
    expect(merlin?.textContent).toBe("Merlin (otvara se u novoj kartici)");
    expect(merlin?.getAttribute("target")).toBe("_blank");
    expect(merlin?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(merlin?.querySelector("svg[aria-hidden='true'][data-link-arrow='external']")).not.toBeNull();
    expect(merlin?.querySelector("span.visually-hidden")?.textContent).toBe(" (otvara se u novoj kartici)");
    expect(host.querySelector('a[href="/aplikacija/student/moji-kolegiji"]')).not.toBeNull();
    // The only styles are the widths of the points' bar and its pass mark, set through the CSSOM: no style attribute for the CSP.
    expect(Array.from(host.querySelectorAll("[style]")).map((e) => e.getAttribute("style"))).toEqual(["left: 50%;", "flex-grow: 30;", "flex-grow: 20;"]);
    expect(await violations(host)).toEqual([]);
  });

  it("leaves out every null and says what is not there yet: no facts, no rules, no literature, no links", async () => {
    const host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    expect(host.querySelector("dl")).toBeNull();
    const text = host.textContent ?? "";
    expect(text).not.toContain("Osnovni podaci iz ISVU-a");
    expect(text).not.toContain("semestar");
    expect(text).toContain("još nisu stigli iz ISVU-a");
    expect(host.querySelector("#kolegij-polaganje")).toBeNull();
    expect(host.querySelector("table")).toBeNull();
    expect(text).not.toContain("Obvezna literatura");
    expect(text).not.toContain("Poveznice");
    expect(text).toContain("U ovom kolegiju zasad nema zadatka.");
    expect(await violations(host)).toEqual([]);
  });

  it("says in one line what is not published yet, and never says so of a part that did not load", async () => {
    weekly.mockResolvedValue(ok({ courseId: ID, weeks: [] }));
    syllabus.mockResolvedValue(ok({ courseId: ID, syllabus: null }));
    let host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    const line = () => host.querySelector('[data-testid="jos-nije-objavljeno"]')?.textContent;
    expect(line()).toBe("Nastavnik još nije objavio tjedni plan nastave, silabus ni način polaganja.");
    for (const id of ["kolegij-tjedni-plan", "kolegij-silabus", "kolegij-polaganje"]) expect(host.querySelector(`#${id}`)).toBeNull();
    act(() => root?.unmount()); root = undefined; document.body.innerHTML = "";

    weekly.mockResolvedValue({ ok: false, status: 503 });
    host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    expect(line()).toBe("Nastavnik još nije objavio silabus ni način polaganja.");
    expect(host.querySelector('[data-testid="tjedni-plan"] [role="alert"]')).not.toBeNull();
    expect(await violations(host)).toEqual([]);
  });

  it("names the rules as the teacher does and lists the required literature next to the links", async () => {
    literature.mockResolvedValue(ok({ sources: [
      { id: "s1", record: { id: "s1", type: "book", authors: [{ kind: "person", family: "Ogledna", given: "Ana" }], year: 2019, title: "Ogledna povijest", publisher: "Ogledna naklada" } },
      { id: "s2", record: { id: "s2", type: "book", authors: [{ kind: "organization", name: "Zavod za primjere" }], year: 2017, title: "Kratki uvod", publisher: "Zavod za primjere" } },
    ] }));
    const host = await page(ok({ course: full, assignments: [], passingRules: rules }));
    expect(literature).toHaveBeenCalledWith({ params: { courseId: ID }, query: undefined, body: undefined });
    expect(host.querySelector('section[aria-labelledby="kolegij-polaganje"] table')).not.toBeNull();
    expect(host.querySelector('nav a[href="#kolegij-literatura"]')?.textContent).toBe("Obvezna literatura");
    const lit = host.querySelector('section[aria-labelledby="kolegij-literatura"]');
    expect(lit?.textContent).toContain("2 naslova");
    expect(Array.from(lit?.querySelectorAll("li") ?? []).map((li) => li.textContent)).toEqual([
      "Ogledna povijestA. Ogledna, Ogledna naklada, 2019.",
      "Kratki uvodZavod za primjere, 2017.",
    ]);
    expect(host.querySelector('section[aria-labelledby="kolegij-vise"]')?.textContent).toBe("PovezniceMerlin (otvara se u novoj kartici)materijali s nastave");
    expect(await violations(host)).toEqual([]);
  });

  it("says a course that is not the caller's in one way, with the way back", async () => {
    const host = await page({ ok: false, status: 404 });
    expect(host.textContent).toContain("Ovaj kolegij nije na Vašem popisu.");
    expect(host.querySelector('a[href="/aplikacija/student/moji-kolegiji"]')).not.toBeNull();
    expect(await violations(host)).toEqual([]);
  });

  it("offers to read again when the server is unavailable", async () => {
    const host = await page({ ok: false, status: 503 });
    expect(host.textContent).toContain("Pokušaj ponovno");
  });

  it("shows the course's announcements under the header, read through the student's own route (NF-N-OBJAVA-WEB)", async () => {
    announcements.mockResolvedValue(ok({ courseId: ID, nextBefore: null, announcements: [{
      announcementId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0f01", groupId: null, title: "Promjena termina", body: "Predavanje je u srijedu.",
      authorId: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0e20", correctsId: null, createdAt: "2026-12-01T09:00:00.000Z",
    }] }));
    const host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(announcements).toHaveBeenCalledWith({ params: { courseId: ID }, query: {}, body: undefined });
    expect(host.querySelector('[data-testid="objave-popis"] h3')?.textContent).toBe("Promjena termina");
    expect(host.querySelector('[data-testid="nova-objava"]')).toBeNull();
    expect(await violations(host)).toEqual([]);
  });

  it("a failed announcements read does not hide the course page, and does not say there are none", async () => {
    announcements.mockResolvedValue({ ok: false, status: 503 });
    const host = await page(ok({ course: bare, assignments: [task(T1, "Ogledni esej", "in_progress")], passingRules: null }));
    await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    expect(host.textContent).toContain("Ogledni esej");
    expect(host.textContent).toContain("Obavijesti kolegija trenutačno nisu dostupne.");
    expect(host.textContent).not.toContain("još nije objavio obavijest");
  });
});

describe("Nastavnici i konzultacije, oznake kolegija", () => {
  const tick = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
  const section = (host: HTMLElement) => host.querySelector('section[aria-labelledby="kolegij-nastavnici"]')!;
  const tasks = [task(T1, "Ogledni esej", "in_progress")];
  // jsdom has no modal dialog.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };

  it("opens the slots of the student's own work from Rezerviraj", async () => {
    works.mockResolvedValue(ok({ works: [{ workId: T3, assignmentId: T1 }, { workId: T2, assignmentId: T2 }] }));
    slots.mockResolvedValue(ok({ slots: [] }));
    const host = await page(ok({ course: full, assignments: tasks, passingRules: null }));
    await tick();
    expect(section(host).textContent).toContain("Ogledna Nastavnica");
    expect(section(host).querySelectorAll("li")).toHaveLength(1);
    await act(async () => section(host).querySelector<HTMLButtonElement>('button[aria-label="Rezerviraj: Ogledni esej"]')!.click());
    await vi.waitFor(async () => { await tick(); expect(document.body.textContent).toContain("Termini konzultacija (0)"); });
    expect(slots).toHaveBeenCalledWith({ params: { documentId: T3 }, query: undefined, body: undefined });
  });

  it("says loading, the empty case, and offers a retry after a failure", async () => {
    works.mockReturnValue(new Promise(() => {}));
    let host = await page(ok({ course: bare, assignments: tasks, passingRules: null }));
    expect(section(host).textContent).toContain("Učitavanje radova za konzultacije");
    act(() => root?.unmount()); root = undefined; document.body.innerHTML = "";

    works.mockReset();
    works.mockResolvedValue({ ok: false, status: 503 });
    host = await page(ok({ course: bare, assignments: tasks, passingRules: null }));
    await tick();
    expect(section(host).textContent).toContain("trenutačno nisu dostupni");
    works.mockResolvedValue(ok({ works: [] }));
    await act(async () => [...section(host).querySelectorAll("button")].find((b) => b.textContent === "Pokušaj ponovno")!.click());
    await tick();
    expect(section(host).textContent).toContain("još nema započetog rada");
  });

  it("keeps the student's star and colour of the course", async () => {
    works.mockResolvedValue(ok({ works: [] }));
    const host = await page(ok({ course: bare, assignments: [], passingRules: null }));
    const star = [...host.querySelectorAll("button")].find((b) => b.textContent?.includes("Označi zvjezdicom"))!;
    await act(async () => star.click());
    expect(star.getAttribute("aria-pressed")).toBe("true");
    const marks = host.querySelector<HTMLElement>('[role=group][aria-label="Moje oznake kolegija"]')!;
    const opener = marks.querySelector<HTMLButtonElement>("button[aria-expanded]")!;
    const colors = host.querySelector(`#${CSS.escape(opener.getAttribute("aria-controls")!)}`)!;
    expect(colors.hasAttribute("inert")).toBe(true);
    await act(async () => opener.click());
    expect(opener.getAttribute("aria-expanded")).toBe("true");
    expect(colors.hasAttribute("inert")).toBe(false);
    const dots = [...colors.querySelectorAll<HTMLInputElement>("input[type=radio]")];
    expect(dots.map((dot) => dot.checked)).toEqual([true, false, false, false, false, false, false]);
    await act(async () => dots[5]!.click());
    expect(dots[5]!.checked).toBe(true);
    expect(opener.closest("[data-slot]")?.getAttribute("data-slot")).toBe("4");
    await act(async () => dots[5]!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(opener.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(opener);
    expect(JSON.parse(localStorage.getItem("ductura.study-marks.v1")!)).toMatchObject({ stars: [ID], colors: { [ID]: 4 } });
    expect(await violations(host)).toEqual([]);
  });
});
