// @vitest-environment jsdom
import type { TeacherCourse } from "@/components/teacher/teacher-courses-read";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import CourseCopyPage from "./CourseCopyPage";
import type { CourseCopyPort, CopyResult, CopySession } from "./client";
import { courseCopyMessages as t } from "./messages.hr";
import { pendingCopyKey } from "./pending";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const source: TeacherCourse = {
  id: "00000000-0000-4000-8000-0000000000b1", name: "Izvorni seminar", academicYear: "2026/2027", aiPolicy: "encouraged",
  assignments: [{
    id: "a1", title: "Ogledni zadatak", workType: "essay", opensAt: "2026-01-03T08:00:00.000Z",
    dueAt: "2026-03-28T15:15:00.000Z", currentVersion: 1, enrolledStudents: 2,
  }],
};
const target: TeacherCourse = {
  id: "00000000-0000-4000-8000-0000000000b2", name: "Sljedeći seminar", academicYear: "2027/2028", aiPolicy: "encouraged", assignments: [],
};
const identity: CopySession = { scope: "a".repeat(64), mark: { tag: "teacher-first-session", at: 1 } };
const key = pendingCopyKey(identity, source.id);
let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  document.body.innerHTML = "";
  globalThis.sessionStorage.clear();
  vi.restoreAllMocks();
});

async function open(courses: TeacherCourse[] = [source, target], selectTarget = true) {
  act(() => root?.unmount());
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const copy = vi.fn<CourseCopyPort["copy"]>();
  const session = vi.fn<CourseCopyPort["session"]>().mockResolvedValue({ kind: "ready", session: identity });
  const port: CourseCopyPort = { read: async () => ({ kind: "ready", courses }), session, copy };
  await act(async () => root?.render(createElement(CourseCopyPage, { courseId: source.id, port })));
  const select = host.querySelector("select");
  if (select && selectTarget) act(() => { select.value = target.id; select.dispatchEvent(new Event("change", { bubbles: true })); });
  return { host, copy, session, submit: async () => act(async () => host.querySelector<HTMLButtonElement>("button[type=submit]")?.click()) };
}

describe("course transfer form", () => {
  it("shows old and shifted dates, then the server-confirmed copy link", async () => {
    const { host, copy, submit } = await open();
    expect(host.querySelector("input")?.value).toBe("364");
    const preview = host.querySelector(`ul[aria-label='${t.preview}']`);
    expect(preview?.textContent).toContain("28.03.2026. u 16:15");
    expect(preview?.textContent).toContain("27.03.2027. u 16:15");
    copy.mockResolvedValue({ kind: "copied", copies: [{ sourceId: "a1", id: "novi-a1" }] });
    await submit();
    expect(host.querySelector("[role=status]")?.textContent).toBe(t.confirmed);
    expect(host.querySelector("li a")?.getAttribute("href")).toBe("/aplikacija/nastavnik/zadatak/novi-a1/uredi");
    expect(host.querySelector("li a")?.textContent).toBe("Ogledni zadatak");
  });

  it.each(["missing", "conflict", "invalid"] as const)("shows the exact %s refusal", async (kind) => {
    const { host, copy, submit } = await open();
    copy.mockResolvedValue({ kind });
    await submit();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors[kind]);
    expect(host.querySelector("button[type=submit]")?.hasAttribute("disabled")).toBe(false);
  });

  it.each([
    { name: "the first attempt", before: [] },
    { name: "a retry of an unknown outcome", before: [{ kind: "unconfirmed" as const }] },
  ])("unlocks the form after a conflict on $name and sends the next transfer under a new key", async ({ before }) => {
    const { host, copy, submit } = await open();
    for (const result of [...before, { kind: "conflict" as const }]) copy.mockResolvedValueOnce(result);
    copy.mockResolvedValueOnce({ kind: "copied", copies: [] });
    for (let sent = 0; sent <= before.length; sent += 1) await submit();
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors.conflict);
    expect(globalThis.sessionStorage.getItem(key)).toBeNull();
    expect(host.querySelector("select")?.disabled).toBe(false);
    expect(host.querySelector("input")?.disabled).toBe(false);
    await submit();
    const keys = copy.mock.calls.map(([, body]) => body.requestKey);
    expect(keys).toHaveLength(before.length + 2);
    expect(new Set(keys).size).toBe(2);
    expect(keys.at(-1)).not.toBe(keys[0]);
  });

  it("updates each labelled deadline on input and blocks a shift outside the allowed range", async () => {
    const { host, copy, submit } = await open();
    const input = host.querySelector("input")!;
    expect(input.inputMode).toBe("numeric");
    const update = (value: string) => act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const dates = () => Array.from(host.querySelectorAll("li small"), (el) => el.parentElement?.textContent?.slice(el.textContent?.length ?? 0));
    expect(dates()).toHaveLength(2);
    expect(dates()[0]).not.toBe(dates()[1]);
    update("0");
    expect(dates()[0]).toBe(dates()[1]);
    update("732");
    expect(dates()[1]).toBe(t.noDate);
    await submit();
    expect(copy).not.toHaveBeenCalled();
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
  it("writes before sending, then restores exactly the same attempt after remount", async () => {
    const first = await open();
    first.copy.mockImplementation(async (_sourceId, body) => {
      expect(JSON.parse(globalThis.sessionStorage.getItem(key)!)).toEqual(body);
      return { kind: "unconfirmed" };
    });
    await first.submit();

    const fresh = await open([source, target], false);
    expect(fresh.copy).not.toHaveBeenCalled();
    expect(fresh.host.querySelector("select")?.value).toBe(target.id);
    expect(fresh.host.querySelector("input")?.value).toBe("364");
    expect(fresh.host.querySelector("[role=alert]")?.textContent).toBe(t.errors.unconfirmed);
    fresh.copy.mockResolvedValueOnce({ kind: "missing" }).mockResolvedValueOnce({ kind: "copied", copies: [] });
    await fresh.submit();
    expect(fresh.host.querySelector("select")?.disabled).toBe(true);
    expect(globalThis.sessionStorage.getItem(key)).not.toBeNull();
    await fresh.submit();
    expect(fresh.copy.mock.calls).toEqual([first.copy.mock.calls[0], first.copy.mock.calls[0]]);
    expect(globalThis.sessionStorage.getItem(key)).toBeNull();
  });

  it.each([
    { targetCourseId: "00000000-0000-4000-8000-0000000000b3", shiftDays: 364 },
    { targetCourseId: target.id, shiftDays: 732 },
  ])("blocks a stale or invalid stored attempt", async (stored) => {
    const previous = JSON.stringify({ ...stored, requestKey: "00000000-0000-4000-8000-000000220001" });
    globalThis.sessionStorage.setItem(key, previous);
    const { host, copy, submit } = await open([source, target], false);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.storageBlocked);
    await submit();
    expect(copy).not.toHaveBeenCalled();
    expect(globalThis.sessionStorage.getItem(key)).toBe(previous);
  });

  it("refuses a session change between opening the form and submission", async () => {
    const { host, copy, session, submit } = await open();
    session.mockResolvedValue({ kind: "ready", session: {
      scope: "b".repeat(64), mark: { tag: "another-teacher-session", at: 2 },
    } });
    await submit();
    expect(host.querySelector("[role=status]")?.textContent).toContain(t.errors.signedOut);
    expect(copy).not.toHaveBeenCalled();
    expect(globalThis.sessionStorage.getItem(key)).toBeNull();
  });
});
