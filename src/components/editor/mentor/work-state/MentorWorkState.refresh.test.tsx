// @vitest-environment jsdom
// A saved milestone deadline refreshes the mentor card: "next" line and the timeline source. Invented data only.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { readConsultationVersions } from "../../../../client/consultation-records";
import { notifyWorkMilestonesChanged } from "../../../../client/work-milestones-changed";
import { MentorWorkState } from "./MentorWorkState";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const reads = vi.hoisted(() => ({ dueAt: "2026-12-10T22:59:00.000Z", count: 0 }));

vi.mock("../../../../client/consultation-records", () => ({
  readConsultationVersions: vi.fn(async () => ({ versions: [], nextBeforeRevision: null })),
}));
vi.mock("../timeline/work-timeline", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../timeline/work-timeline")>()),
  readRoster: async () => [],
  readMilestones: async () => {
    reads.count += 1;
    return [{ id: "m1", title: "Nacrt rada", description: "", dueAt: reads.dueAt, state: "open" }];
  },
}));
vi.mock("./after-stage", () => ({ readAfterStage: async () => ({ kind: "none" }) }));
vi.mock("../../../teacher/teacher-courses-read", () => ({
  readTeacherCourses: async () => ({ kind: "ready", courses: ["a", "b"].map((id) => ({
    id, name: "Ogledni kolegij " + id, academicYear: "2026./2027.", assignments: [],
  })) }),
}));

describe("MentorWorkState after a milestone deadline change", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; reads.count = 0; });
  const settle = async () => { for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); }); };

  it("shows the new deadline without a reload when the milestones section saves one", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(<MentorWorkState documentId="w1" role="teacher" submitted={false} />));
    await settle();
    expect(host.textContent).toContain("Nacrt rada");
    const before = host.textContent;
    reads.dueAt = "2099-12-20T22:59:00.000Z";
    notifyWorkMilestonesChanged("w1");
    await settle();
    expect(reads.count).toBe(2);
    expect(host.textContent).not.toBe(before);
    expect(host.textContent).toContain("2099");
  });

  it("ignores a change of another work", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(<MentorWorkState documentId="w1" role="teacher" submitted={false} />));
    await settle();
    notifyWorkMilestonesChanged("w2");
    await settle();
    expect(reads.count).toBe(1);
  });

  it("keeps the selected course and focus only while refreshing the same accessible work", async () => {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    const show = (documentId: string, submitted: boolean) => act(async () => {
      root!.render(<MentorWorkState documentId={documentId} role="teacher" submitted={submitted} />);
    });
    const students = () => [...host.querySelectorAll("button")].find((button) => button.textContent === "Moji studenti");
    await show("w1", true);
    await act(async () => { students()!.click(); });
    const course = host.querySelector("dialog[open] select") as HTMLSelectElement;
    course.focus();
    await act(async () => {
      course.value = "b";
      course.dispatchEvent(new Event("change", { bubbles: true }));
    });
    let deny!: () => void;
    vi.mocked(readConsultationVersions).mockImplementationOnce(() => new Promise((resolve) => { deny = () => resolve(null); }));
    await show("w1", false);
    expect(host.querySelector("dialog[open] select")).toBe(course);
    expect(course.value).toBe("b");
    expect(document.activeElement).toBe(course);
    await act(async () => { deny(); });
    expect(host.querySelector("dialog")).toBeNull();
    expect(students()).toBeUndefined();

    await show("w1", true);
    expect(students()).toBeDefined();
    vi.mocked(readConsultationVersions).mockImplementationOnce(() => new Promise(() => {}));
    await show("w2", true);
    expect(students()).toBeUndefined();
  });
});
