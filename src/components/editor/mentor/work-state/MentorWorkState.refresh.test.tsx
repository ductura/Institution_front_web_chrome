// @vitest-environment jsdom
// A saved milestone deadline refreshes the mentor card: "next" line and the timeline source. Invented data only.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { notifyWorkMilestonesChanged } from "../../../../client/work-milestones-changed";
import { MentorWorkState } from "./MentorWorkState";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const reads = vi.hoisted(() => ({ dueAt: "2026-12-10T22:59:00.000Z", count: 0, waits: null as null | Array<() => void> }));

vi.mock("../../../../client/consultation-records", () => ({
  readConsultationVersions: async () => ({ versions: [], nextCursor: null }),
}));
vi.mock("../timeline/work-timeline", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../timeline/work-timeline")>()),
  readMilestones: async () => {
    reads.count += 1;
    const { dueAt } = reads;
    if (reads.waits) await new Promise<void>((go) => { reads.waits!.push(go); });
    return [{ id: "m1", title: "Nacrt rada", description: "", dueAt, state: "open" }];
  },
}));
vi.mock("../../../teacher/mentored-students/MentoredStudents", () => ({ MentoredStudents: () => null }));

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

  it("after two changes in a row the older answer, arriving last, does not win", async () => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(<MentorWorkState documentId="w1" role="teacher" submitted={false} />));
    await settle();
    reads.waits = [];
    reads.dueAt = "2098-12-20T22:59:00.000Z";
    notifyWorkMilestonesChanged("w1");
    reads.dueAt = "2099-12-20T22:59:00.000Z";
    notifyWorkMilestonesChanged("w1");
    const [older, newer] = reads.waits;
    reads.waits = null;
    newer!();
    await settle();
    older!();
    await settle();
    expect(host.textContent).toContain("2099");
    expect(host.textContent).not.toContain("2098");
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
});
