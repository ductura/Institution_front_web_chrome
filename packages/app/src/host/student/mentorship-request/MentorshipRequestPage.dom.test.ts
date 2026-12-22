// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { readMyMentorshipRequests, type StudentMentorshipCall } from "../../../../../../src/client/mentorship";
import { decideMentorshipRequest } from "../../../../../../src/client/mentorship-requests";
import { FAKE_TEACHERS, fakeMentorshipServer } from "./fake-port";
import MentorshipRequestPage from "./MentorshipRequestPage";
import type { OpenedCall } from "./opened";
import { mentorshipRequestText as t, refreshRequests } from "./messages.hr";
import { stubCall } from "../../shared/api-call-stub";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../teacher/mentorships/StudentSubstitutes", () => ({ StudentSubstitutes: () => null }));
vi.mock("../../settings/region/use-region", () => ({ useRegion: () => ({ date: (value: string) => value }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function mount(call: StudentMentorshipCall, test: (host: HTMLElement) => Promise<void>) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(createElement(MentorshipRequestPage, {
        keyDates: () => async () => ({ ok: true as const, status: 200, body: { dates: [] } }),
        call: () => call, openedBy: () => stubCall<OpenedCall>(async () => ({ ok: false as const, status: 503, code: "offline" })),
      }));
    });
    await test(host);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
}

it("checks an uncertain submission without sending twice and keeps the selected teacher", async () => {
  const server = fakeMentorshipServer();
  let writes = 0;
  await mount(async (operation, input) => {
    const result = await server.student(operation, input);
    if (operation !== "mentorship.requests.post") return result;
    writes++;
    return { ok: false, status: 503, code: "offline" };
  }, async host => {
    const teacher = host.querySelector("select")!;
    const send = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await act(async () => {
      teacher.selectedIndex = 1;
      teacher.dispatchEvent(new Event("change", { bubbles: true }));
    });
    const selection = teacher.value;
    await act(async () => { send.click(); });
    expect(host.textContent).toContain(t.unknown);
    expect(send.disabled).toBe(true);
    await act(async () => { [...host.querySelectorAll("button")].find(b => b.textContent === refreshRequests)!.click(); });
    expect(host.textContent).toContain(t.status.requested);
    expect(host.textContent).not.toContain(t.unknown);
    expect(teacher.value).toBe(selection);
    expect(writes).toBe(1);
    const action = host.querySelector('[data-testid="mentorship-request"] button')!;
    expect(document.getElementById(action.getAttribute("aria-describedby")!)?.textContent).toContain("Marko");
  });
});

it("offers a read-only retry for unavailable teachers and disables submission for an empty list", async () => {
  let reads = 0;
  await mount(async (operation, input) => {
    if (operation !== "mentorship.student-mentor-candidates.get") return fakeMentorshipServer().student(operation, input);
    return ++reads === 1 ? { ok: false, status: 503, code: "offline" } : { ok: true, status: 200, body: { candidates: [] } };
  }, async host => {
    expect(host.textContent).toContain(t.candidatesUnavailable);
    await act(async () => { [...host.querySelectorAll("button")].find(b => b.textContent === t.retry)!.click(); });
    expect(host.textContent).toContain(t.noCandidates);
    expect(host.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled).toBe(true);
  });
});

it("checks an uncertain withdrawal with a read and never repeats the withdrawal", async () => {
  const server = fakeMentorshipServer();
  await server.student("mentorship.requests.post", { body: { teacherId: FAKE_TEACHERS[0].teacherId, workType: "bachelor_thesis" } });
  let writes = 0;
  await mount(async (operation, input) => {
    const result = await server.student(operation, input);
    if (operation !== "mentorship.request-withdraw.post") return result;
    writes++;
    return { ok: false, status: 503, code: "offline" };
  }, async host => {
    const withdraw = host.querySelector<HTMLButtonElement>('[data-testid="mentorship-request"] button')!;
    await act(async () => { withdraw.click(); });
    expect(withdraw.disabled).toBe(true);
    await act(async () => { [...host.querySelectorAll("button")].find(b => b.textContent === refreshRequests)!.click(); });
    expect(host.textContent).toContain(t.status.withdrawn);
    const ended = host.querySelector('[data-testid="mentorship-request"] time:last-child')!;
    expect(ended.textContent).toBe(t.withdrawnOn.replace("{date}", ended.getAttribute("datetime")!));
    expect(host.querySelector('[data-testid="mentorship-request"] button')).toBeNull();
    expect(writes).toBe(1);
  });
});

it("pairs each state with its available action and focuses the form for a different mentor", async () => {
  const server = fakeMentorshipServer();
  const teacherId = FAKE_TEACHERS[0].teacherId;
  for (const workType of ["bachelor_thesis", "master_thesis", "doctoral_thesis"]) {
    await server.student("mentorship.requests.post", { body: { teacherId, workType } });
  }
  const read = await readMyMentorshipRequests(server.student);
  if (read.kind !== "ready") throw new Error("expected requests");
  await decideMentorshipRequest(server.teacher, { requestId: read.requests[0]!.requestId, decision: "approve" });
  await decideMentorshipRequest(server.teacher, { requestId: read.requests[1]!.requestId, decision: "decline" });
  await mount(server.student, async host => {
    const rows = host.querySelectorAll('[data-testid="mentorship-request"]');
    expect(rows[0]!.querySelector('[data-state="approved"]')?.textContent).toBe(t.status.approved);
    expect(rows[0]!.querySelector("button")).toBeNull();
    expect(rows[0]!.querySelectorAll("time")).toHaveLength(2);
    expect(rows[2]!.querySelector('[data-state="requested"]')?.textContent).toBe(t.status.requested);
    expect(rows[2]!.querySelector("button")?.textContent).toBe(t.withdraw);
    expect(rows[2]!.querySelectorAll("time")).toHaveLength(1);
    expect(rows[1]!.querySelector('[data-state="declined"]')?.textContent).toBe(t.status.declined);
    const retarget = rows[1]!.querySelector("button")!;
    expect(retarget.textContent).toBe(t.retarget);
    await act(async () => { retarget.click(); });
    const [teacher, work] = host.querySelectorAll("select");
    expect(document.activeElement).toBe(teacher);
    expect(work?.value).toBe("master_thesis");
  });
});
