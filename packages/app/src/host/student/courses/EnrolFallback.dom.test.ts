// @vitest-environment jsdom
// VIZ-UPIS-KODOM: enrolling by code is a quiet fallback. Every place opens the one existing flow (/upis), and
// the page offers it once at its foot, with no menu that repeats it. Invented data only.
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
vi.mock("@/client/api", async (original) => ({ ...(await original<object>()), createApi: () => ({}), goToSignIn: () => undefined }));
import { HostContext, type HostValue } from "../../context";
import { MyCoursesPage } from "./CoursesPages";
import { AddCourseSlot, SyncLine, UnrecognisedNotice } from "./EnrolFallback";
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

describe("the other quiet places all open the same flow", () => {
  it("place 4: says where the courses come from without inventing a time, and the link goes to /upis", async () => {
    const host = await mount(h(SyncLine, { base: "/aplikacija" }));
    expect(host.textContent).toContain(t.fromIsvu);
    expect(host.textContent).not.toMatch(/osvježeno/);
    await act(async () => { host.querySelector<HTMLButtonElement>("button")!.click(); });
    expect(push).toHaveBeenCalledExactlyOnceWith("/student/upis-u-kolegij");
  });

  it("place 4: with a time it says when", async () => {
    const host = await mount(h(SyncLine, { base: "/aplikacija", syncedAt: "danas u 7:14" }));
    expect(host.textContent).toContain("Iz ISVU-a, osvježeno danas u 7:14.");
  });

  it("place 5: the dashed slot goes to /upis", async () => {
    const host = await mount(h(AddCourseSlot, { base: "/aplikacija" }));
    const slot = host.querySelector<HTMLButtonElement>("button")!;
    expect(slot.textContent).toBe(t.addSlot);
    await act(async () => { slot.click(); });
    expect(push).toHaveBeenCalledExactlyOnceWith("/student/upis-u-kolegij");
  });

  it("place 8: draws nothing without a signal, and with one names it and goes to /upis", async () => {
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

  it("offers enrolling at the foot with one button, and no menu that holds only the same thing", async () => {
    const host = await page(read);
    expect(host.querySelector('[aria-haspopup="menu"]')).toBeNull();
    const missing = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.missing)!;
    await act(async () => { missing.click(); });
    expect(push).toHaveBeenCalledExactlyOnceWith("/student/upis-u-kolegij");
    expect(await violations(host)).toEqual([]);
  });

  it("has no gold enrol button and no sync line: the slot and \"Nešto nedostaje?\" at the foot, no notice", async () => {
    const host = await page(read);
    expect(host.querySelector("h1")).not.toBeNull();
    // Daniel 6. 12.: no "Kolegiji stižu iz ISVU-a"; the fallback sits after the last course.
    expect(host.textContent).not.toContain(t.fromIsvu);
    expect(host.textContent).toContain(t.missing);
    const course = host.querySelector('section[aria-labelledby="kolegij-c1"]')!;
    const missing = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.missing)!;
    expect(course.compareDocumentPosition(missing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(host.querySelector('[data-tone="primary"]')).toBeNull();
    const slot = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.addSlot);
    expect(slot).toBeDefined();
    expect(host.textContent).not.toContain(t.unrecognisedOne);
    // Every place leads to the same flow.
    for (const button of [slot!, Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.missing)!]) {
      await act(async () => { button.click(); });
    }
    expect(push.mock.calls).toEqual([["/student/upis-u-kolegij"], ["/student/upis-u-kolegij"]]);
    expect(await violations(host)).toEqual([]);
  });

  it("shows the notice only when told something was not recognised", async () => {
    const host = await page(read, { unrecognised: 1 });
    expect(host.textContent).toContain(t.unrecognisedOne);
  });

  it("an empty list keeps one quiet (ghost) button, not a gold one", async () => {
    const host = await page({ kind: "ready", courses: [], states: null });
    const enrol = Array.from(host.querySelectorAll("button")).find((b) => b.textContent === t.enroll)!;
    expect(enrol.getAttribute("data-tone")).toBe("ghost");
    expect(host.textContent).not.toContain(t.addSlot);
  });
});
