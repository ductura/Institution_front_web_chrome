// @vitest-environment jsdom
// SKP-10: while the course list is read, /nastavnik/zadatak/novi is marked busy and offers no choice, no empty-list
// message and no "missing course" alert; the choice appears only after the answer. axe runs over both states.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";

type Read = { kind: "ready"; courses: { id: string; name: string; academicYear: string; aiPolicy: string }[] } | { kind: "unavailable" };
let release: (read: Read) => void = () => undefined;
vi.mock("@/client/api", async (original) => ({ ...(await original<object>()), createApi: () => ({}), goToSignIn: () => undefined }));
vi.mock("@/components/teacher/teacher-courses-read", () => ({
  readTeacherCourses: () => new Promise<Read>((resolve) => { release = resolve; }),
}));

import NewAssignmentPage from "./new-assignment";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/zadatak/novi" }, role: "teacher" } as unknown as HostValue;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

describe("NewAssignmentPage loading (SKP-10)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  async function mount(courseId?: string) {
    const host = document.createElement("div");
    host.setAttribute("lang", "hr");
    const main = document.createElement("main");
    host.append(main);
    document.body.append(host);
    root = createRoot(main);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(NewAssignmentPage, { courseId }))); });
    return host;
  }
  const violations = async (host: HTMLElement) =>
    (await axe.run(host, { runOnly: { type: "tag", values: TAGS }, rules: { "color-contrast": { enabled: false } } })).violations.map((v) => v.id);

  it("is busy with a status and no choice while loading, then shows the courses", async () => {
    const host = await mount();
    const busy = host.querySelector('[aria-busy="true"]');
    expect(busy).not.toBeNull();
    expect(busy!.querySelector('[role="status"]')).not.toBeNull();
    expect(host.querySelector("ul, li, a[href*='zadatak/novi?'], [role='alert']")).toBeNull();
    expect(host.querySelector('[role="radiogroup"], input')).toBeNull();
    expect(await violations(host)).toEqual([]);

    await act(async () => { release({ kind: "ready", courses: [{ id: "c1", name: "Ogledni kolegij", academicYear: "2026./2027.", aiPolicy: "partially_allowed" }] }); });
    expect(host.querySelector('[aria-busy="true"]')).toBeNull();
    const picker = host.querySelector<HTMLSelectElement>('select[name="kolegij"]')!;
    expect(picker.options).toHaveLength(1);
    expect(picker.value).toBe("c1");
    expect(host.textContent).toContain("Ogledni kolegij");
    expect(await violations(host)).toEqual([]);
  });

  it("does not report a missing course while the list is still loading", async () => {
    const host = await mount("c1");
    expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });

  it("is not busy when the read failed: the error and retry stay", async () => {
    const host = await mount();
    await act(async () => { release({ kind: "unavailable" }); });
    expect(host.querySelector('[aria-busy="true"]')).toBeNull();
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(host.querySelector("button")).not.toBeNull();
  });
});
