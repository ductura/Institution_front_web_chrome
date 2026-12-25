// @vitest-environment jsdom
// VIZ-UPIS-KODOM: enrolling by code is a quiet fallback. Every place opens the one existing flow (/upis), and
// the page offers it once beside its title, with no menu that repeats it. Invented data only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

vi.mock("./read", async (original) => ({
  ...(await original<object>()),
  readCourses: vi.fn(),
  readExtensions: vi.fn(async () => new Map()),
}));
vi.mock("@/client/api", async (original) => ({ ...(await original<object>()), createApi: () => async () => ({ kind: "unavailable" }), goToSignIn: () => undefined }));
import { HostContext, type HostValue } from "../../context";
import { MyCoursesPage } from "./CoursesPages";
import look from "../look/look.module.css";
import { UnrecognisedNotice } from "./EnrolFallback";
import { coursesText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const HOST = { base: "/aplikacija", page: { path: "/student/moji-kolegiji" }, role: "student" } as unknown as HostValue;

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; push.mockReset(); });

async function mount(node: ReturnType<typeof h>) {
  const host = document.createElement("main");
  host.setAttribute("lang", "hr");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(node); });
  return host;
}
const violations = async (host: HTMLElement) =>
  (await axe.run(host, { runOnly: { type: "tag", values: TAGS }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

describe("the notice about courses ISVU did not recognise", () => {
  it("draws nothing without a signal, and with one names it and goes to /upis", async () => {
    for (const count of [undefined, null, 0, Number.NaN]) {
      const none = await mount(h(UnrecognisedNotice, { base: "/aplikacija", count }));
      expect(none.textContent).toBe("");
      act(() => root?.unmount());
      none.remove();
    }
    const host = await mount(h(UnrecognisedNotice, { base: "/aplikacija", count: 1 }));
    expect(host.textContent).toContain(t.unrecognisedOne);
    await act(async () => { host.querySelector<HTMLButtonElement>("button")!.click(); });
    expect(push).toHaveBeenCalledExactlyOnceWith("/student/upis-u-kolegij");
    act(() => root?.render(h(UnrecognisedNotice, { base: "/aplikacija", count: 3 })));
    expect(host.textContent).toContain("Nije prepoznato kolegija: 3");
    expect(await violations(host)).toEqual([]);
  });
});

describe("the courses page", () => {
  const read = { kind: "ready", courses: [{ id: "c1", name: "Metodologija istraživanja", assignments: [] }], states: null };

  async function page(result: unknown, props: { unrecognised?: number | null } = {}) {
    const { readCourses } = await import("./read");
    (readCourses as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(result);
    return mount(h(HostContext.Provider, { value: HOST }, h(MyCoursesPage, props)));
  }

  it("offers enrolling once, as a quiet button beside the title, with no menu that repeats it", async () => {
    const host = await page(read);
    expect(host.querySelector("h1")).not.toBeNull();
    expect(host.querySelector('[aria-haspopup="menu"]')).toBeNull();
    const ways = Array.from(host.querySelectorAll("button")).filter((b) => b.textContent === t.enroll);
    expect(ways).toHaveLength(1);
    expect(ways[0]!.className).not.toContain(look.main);
    expect(host.textContent).not.toContain(t.unrecognisedOne);
    await act(async () => { ways[0]!.click(); });
    expect(push).toHaveBeenCalledExactlyOnceWith("/student/upis-u-kolegij");
    expect(await violations(host)).toEqual([]);
  });

  it("shows the notice only when told something was not recognised", async () => {
    const host = await page(read, { unrecognised: 1 });
    expect(host.textContent).toContain(t.unrecognisedOne);
  });

  it("an empty list keeps one quiet button, not a gold one, and no search", async () => {
    const host = await page({ kind: "ready", courses: [], states: null });
    expect(host.textContent).toContain(t.coursesEmpty);
    const enrol = Array.from(host.querySelectorAll("button")).filter((b) => b.textContent === t.enroll);
    expect(enrol).toHaveLength(1);
    expect(enrol[0]!.className).not.toContain(look.main);
    expect(host.querySelector("input")).toBeNull();
    expect(await violations(host)).toEqual([]);
  });

  // VIZ-UPIS-MJESTO-3: the search of the courses; no hit says so and offers the one enrol flow.
  async function type(host: HTMLElement, text: string) {
    await act(async () => {
      const el = host.querySelector<HTMLInputElement>("input")!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }
  const names = (host: HTMLElement) => Array.from(host.querySelectorAll("li strong"), (e) => e.textContent);

  it("filters the courses by name without diacritics, opens the hit, and with no hit names the query and opens /upis", async () => {
    const host = await page({ kind: "ready", states: null, courses: [{ id: "c1", name: "Fonetika i fonologija", assignments: [] }, { id: "c2", name: "Općenito o rječniku", assignments: [] }] });
    await type(host, "rjecnik");
    expect(names(host)).toEqual(["Općenito o rječniku"]);
    expect(host.querySelector("#odabrani-kolegij h2")?.textContent).toBe("Općenito o rječniku");
    expect(await violations(host)).toEqual([]);
    await type(host, "Pragmatika");
    expect(host.textContent).toContain(t.searchNone.replace("{q}", "Pragmatika"));
    expect(await violations(host)).toEqual([]);
    const action = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.searchEnrol)!;
    await act(async () => action.click());
    expect(push).toHaveBeenCalledExactlyOnceWith("/student/upis-u-kolegij");
  });

  it("tells namesakes apart by their year", async () => {
    const host = await page({ kind: "ready", states: null, courses: [
      { id: "c1", name: "Sintaksa hrvatskoga", academicYear: "2024/2025", assignments: [] },
      { id: "c2", name: "Sintaksa hrvatskoga", academicYear: "2025/2026", assignments: [] },
    ] });
    await type(host, "sintak");
    expect(names(host)).toHaveLength(2);
    await type(host, "sintak 2025./26.");
    expect(names(host)).toHaveLength(1);
    expect(host.querySelector("#odabrani-kolegij")?.textContent).toContain("2025./26.");
  });
});
