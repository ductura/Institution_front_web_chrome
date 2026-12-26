// @vitest-environment jsdom
// NF-N-KAL-WEB: the teacher's calendar over createApi with a stand-in transport. Invented data only.
import { besideRetry } from "@ductura/ui";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { createApi, signInHref } from "../../../../../../src/client/api";
import { HostContext, type HostValue } from "../../context";
import { ReturnContext } from "../../shared/return-state";
import TeacherCalendarPage from "./TeacherCalendarPage";
import { calendarText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A1 = "00000000-0000-4000-8000-0000000000a1";
const C1 = "00000000-0000-4000-8000-0000000000c1";
const C2 = "00000000-0000-4000-8000-0000000000c2";
const row = (over: Record<string, unknown>) => ({
  kind: "assignment_due", at: "2026-12-10T22:59:00.000Z", day: "2026-12-10", title: "Ogledni zadatak", label: null, state: null,
  assignmentId: A1, courseId: C1, courseName: "Ogledni kolegij", mentorshipId: null, ...over,
});
const ITEMS = [
  row({ title: "Drugi zadatak", kind: "consultation", courseId: C2, courseName: "Ekologija grada", at: "2026-12-09T09:00:00.000Z", day: "2026-12-09" }),
  row({}),
];
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/kalendar" }, role: "teacher" } as unknown as HostValue;

describe("TeacherCalendarPage in the browser", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  const mount = async (answers: { status: number; body: unknown }[]) => {
    const urls: string[] = [];
    const left: string[] = [];
    let n = 0;
    const client = () => createApi({
      baseUrl: "http://127.0.0.1:1",
      fetchImpl: async (input) => {
        urls.push(String(input instanceof Request ? input.url : input));
        const a = answers[Math.min(n++, answers.length - 1)]!;
        return new Response(JSON.stringify(a.body), { status: a.status, headers: { "content-type": "application/json" } });
      },
    });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const visits = new Map();
    const render = async (key: string) => act(async () => {
      root?.render(h(ReturnContext.Provider, { value: visits }, h(HostContext.Provider, { value: HOST },
        h(TeacherCalendarPage, { key, client, today: "2026-12-10", leave: (href: string) => left.push(href) }))));
    });
    await render("initial");
    return { host, urls, left, render };
  };
  const click = async (el: Element | null | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
  const pick = async (host: HTMLElement, label: string, value: string) => {
    const select = [...host.querySelectorAll("label")].find((l) => l.textContent === label)!.control as HTMLSelectElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!.call(select, value);
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };
  const kind = (host: HTMLElement, label: string) => [...host.querySelectorAll(`[aria-label="${t.filters.kind}"] button`)].find((b) => b.textContent === label);
  const titles = (host: HTMLElement) => [...host.querySelectorAll("li a")].map((a) => a.textContent);

  it("asks for the week of today and lists the items by day with links", async () => {
    const { host, urls } = await mount([{ status: 200, body: { items: ITEMS } }]);
    expect(urls[0]).toContain("/api/v1/teacher/deadline-calendar?from=2026-12-07&to=2026-12-13");
    expect(titles(host)).toEqual(["Drugi zadatak", "Ogledni zadatak"]);
    expect(host.querySelector("a")?.getAttribute("href")).toBe(`/aplikacija/nastavnik/zadatak/${A1}/predaje`);
    expect(host.textContent).toContain(t.resultCount(2));
    expect(host.textContent).toContain("23:59");
  });

  it("notes a week with deadlines of two courses, and stays silent for one course", async () => {
    const two = [...ITEMS.slice(1), row({ title: "Treći zadatak", courseId: C2, courseName: "Ekologija grada", day: "2026-12-11", at: "2026-12-11T22:59:00.000Z", assignmentId: "00000000-0000-4000-8000-0000000000a2" })];
    const { host } = await mount([{ status: 200, body: { items: two } }]);
    expect(host.textContent).toContain(t.busy.heading);
    expect(host.textContent).toContain(t.busy.week("7. 12. 2026.", "13. 12. 2026.", "Ekologija grada, Ogledni kolegij"));
    act(() => root?.unmount());
    document.body.innerHTML = "";
    const quiet = await mount([{ status: 200, body: { items: ITEMS } }]);
    expect(quiet.host.textContent).not.toContain(t.busy.heading);
  });

  it("narrows the week without rereading and restores the chosen date on return", async () => {
    const { host, urls, render } = await mount([{ status: 200, body: { items: ITEMS } }]);
    const days = () => [...host.querySelectorAll(`[aria-label="${t.chooseDay}"] button`)];
    expect(days()).toHaveLength(7);
    expect(days()[3]?.getAttribute("aria-current")).toBe("date");
    await click(days()[2]);
    expect(titles(host)).toEqual(["Drugi zadatak"]);
    expect(urls).toHaveLength(1);
    await render("back");
    expect(days()[2]?.getAttribute("aria-pressed")).toBe("true");
    expect(titles(host)).toEqual(["Drugi zadatak"]);
    await click(days()[4]);
    expect(host.textContent).toContain(t.emptyDay);
    await click(days()[4]);
    expect(titles(host)).toHaveLength(2);
    expect(urls).toHaveLength(2);
  });

  it("synchronizes the weekday overview and strip and clears the choice on filter changes", async () => {
    const { host, urls } = await mount([{ status: 200, body: { items: ITEMS } }]);
    const overview = host.querySelectorAll('[aria-labelledby="calendar-summary"] button');
    await click(overview[3]);
    expect(titles(host)).toEqual(["Ogledni zadatak"]);
    expect(host.querySelector('button[aria-current="date"]')?.getAttribute("aria-pressed")).toBe("true");
    await pick(host, t.filters.course, C2);
    expect(titles(host)).toEqual(["Drugi zadatak"]);
    expect(urls).toHaveLength(1);
  });

  it("filters by course and by kind, and says so when nothing is left", async () => {
    const { host } = await mount([{ status: 200, body: { items: ITEMS } }]);
    await pick(host, t.filters.course, C2);
    expect(titles(host)).toEqual(["Drugi zadatak"]);
    await click(kind(host, t.kinds.assignment_due));
    expect(host.textContent).toContain(t.emptyFiltered);
    expect(host.querySelector("li a")).toBeNull();
  });

  it("switches to the list (eight weeks) and steps the period with a new read", async () => {
    const { host, urls } = await mount([{ status: 200, body: { items: ITEMS } }]);
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.views.list));
    expect(urls.at(-1)).toContain("from=2026-12-07&to=2027-01-31");
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.nav.next));
    expect(urls.at(-1)).toContain("from=2027-02-01");
  });

  it("returns directly to the chosen period, mode and filters with fresh data", async () => {
    const { host, urls, render } = await mount([{ status: 200, body: { items: ITEMS } }]);
    const button = (text: string) => [...host.querySelectorAll("button")].find(b => b.textContent === text);
    await click(button(t.views.list));
    await click(button(t.nav.next));
    await pick(host, t.filters.course, C2);
    await click(kind(host, t.kinds.consultation));
    const previous = urls.at(-1);
    await render("back");
    expect(urls).toHaveLength(4);
    expect(urls.at(-1)).toBe(previous);
    expect(button(t.views.list)?.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("select")!.value).toBe(C2);
    expect(kind(host, t.kinds.consultation)?.getAttribute("aria-pressed")).toBe("true");
    expect(titles(host)).toEqual(["Drugi zadatak"]);
  });

  it("keeps a course filter visible even in a period without that course", async () => {
    const { host } = await mount([
      { status: 200, body: { items: ITEMS } },
      { status: 200, body: { items: [row({})] } },
    ]);
    await pick(host, t.filters.course, C2);
    await click([...host.querySelectorAll("button")].find(b => b.textContent === t.nav.next));
    expect(host.querySelector("select")?.value).toBe(C2);
    expect(host.textContent).toContain(t.emptyFiltered);
    await pick(host, t.filters.course, "");
    expect(titles(host)).toEqual(["Ogledni zadatak"]);
  });

  it("says an empty period is empty", async () => {
    const { host } = await mount([{ status: 200, body: { items: [] } }]);
    expect(host.textContent).toContain(t.empty);
    expect(host.querySelector("#calendar-summary")).toBeNull();
    expect(host.querySelectorAll("button time")).toHaveLength(7);
  });

  it("an unavailable read is an error with a real second read, never an empty calendar", async () => {
    const { host, urls } = await mount([{ status: 503, body: { error: "unavailable" } }, { status: 200, body: { items: ITEMS } }]);
    expect(host.textContent).toContain(besideRetry(t.unavailable));
    expect(host.textContent).not.toContain(t.empty);
    await click([...host.querySelectorAll("button")].find((b) => b.textContent === t.retry));
    expect(urls).toHaveLength(2);
    expect(titles(host)).toHaveLength(2);
  });

  it("a malformed answer is unavailable", async () => {
    const { host } = await mount([{ status: 200, body: { items: [{ kind: "nonsense" }] } }]);
    expect(host.textContent).toContain(besideRetry(t.unavailable));
  });

  it("signed out goes to sign-in and back here; forbidden is not an error", async () => {
    const { left } = await mount([{ status: 401, body: { error: "unauthorized" } }]);
    expect(left).toEqual([signInHref("/aplikacija/nastavnik/kalendar")]);
    document.body.innerHTML = "";
    const { host } = await mount([{ status: 403, body: { error: "forbidden" } }]);
    expect(host.textContent).not.toContain(besideRetry(t.unavailable));
  });
});
