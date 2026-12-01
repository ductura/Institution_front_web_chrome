// @vitest-environment jsdom
import type { TeacherCourse } from "@/components/teacher/teacher-courses-read";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import CourseCopyPage from "./CourseCopyPage";
import type { CourseCopyPort, CopyResult } from "./client";
import { courseCopyMessages as t } from "./messages.hr";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const source: TeacherCourse = {
  id: "source", name: "Izvorni seminar", academicYear: "2026/2027", aiPolicy: "encouraged",
  assignments: [{
    id: "a1", title: "Izmišljeni zadatak", workType: "essay", opensAt: "2026-01-03T08:00:00.000Z",
    dueAt: "2026-03-28T15:15:00.000Z", currentVersion: 1, enrolledStudents: 2,
  }],
};
const target: TeacherCourse = {
  id: "target", name: "Sljedeći seminar", academicYear: "2027/2028", aiPolicy: "encouraged", assignments: [],
};
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

async function open(courses: TeacherCourse[] = [source, target]) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const copy = vi.fn<CourseCopyPort["copy"]>();
  const port: CourseCopyPort = { read: async () => ({ kind: "ready", courses }), copy };
  await act(async () => root?.render(createElement(CourseCopyPage, { courseId: source.id, port })));
  const select = host.querySelector("select");
  if (select) act(() => { select.value = target.id; select.dispatchEvent(new Event("change", { bubbles: true })); });
  return { host, copy, submit: async () => act(async () => host.querySelector<HTMLButtonElement>("button[type=submit]")?.click()) };
}

describe("course transfer form", () => {
  it("shows old and shifted dates, then the server-confirmed copy link", async () => {
    const { host, copy, submit } = await open();
    expect(host.querySelector("input")?.value).toBe("364");
    expect(host.querySelector("tbody")?.textContent).toContain("28. ožujka 2026. u 16:15");
    expect(host.querySelector("tbody")?.textContent).toContain("27. ožujka 2027. u 16:15");
    copy.mockResolvedValue({ kind: "copied", copies: [{ sourceId: "a1", id: "novi-a1" }] });
    await submit();
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.confirmed);
    expect(host.querySelector("li a")?.getAttribute("href")).toBe("/aplikacija/nastavnik/zadatak/novi-a1/uredi");
    expect(host.querySelector("li a")?.textContent).toBe("Izmišljeni zadatak");
  });

  it.each(["missing", "conflict", "invalid"] as const)("shows the exact %s refusal", async (kind) => {
    const { host, copy, submit } = await open();
    copy.mockResolvedValue({ kind });
    await submit();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors[kind]);
    expect(host.querySelector("button[type=submit]")?.hasAttribute("disabled")).toBe(kind === "conflict");
  });

  it("asks the administrator when no target is available", async () => {
    const { host } = await open([source]);
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.noTarget);
    expect(host.querySelector("button[type=submit]")).toBeNull();
  });

  it("keeps the submitted target, shift and key on uncertain retry", async () => {
    const { host, copy, submit } = await open();
    copy.mockResolvedValueOnce({ kind: "unconfirmed" } satisfies CopyResult)
      .mockResolvedValueOnce({ kind: "copied", copies: [] });
    await submit();
    expect(host.querySelector("select")?.disabled).toBe(true);
    expect(host.querySelector("input")?.disabled).toBe(true);
    expect(host.querySelector("button[type=submit]")?.textContent).toBe(t.retryCopy);
    await submit();
    expect(copy).toHaveBeenCalledTimes(2);
    expect(copy.mock.calls[0]).toEqual(copy.mock.calls[1]);
    expect(copy.mock.calls[0]?.[1]).toMatchObject({ targetCourseId: target.id, shiftDays: 364, requestKey: expect.any(String) });
  });
});
