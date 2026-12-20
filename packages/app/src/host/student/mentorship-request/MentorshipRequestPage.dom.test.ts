// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import type { StudentMentorshipCall } from "../../../../../../src/client/mentorship";
import { FAKE_TEACHERS, fakeMentorshipServer } from "./fake-port";
import MentorshipRequestPage from "./MentorshipRequestPage";
import { mentorshipRequestText as t, refreshRequests } from "./messages.hr";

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
        call: () => call, openedBy: () => async () => ({ ok: false as const, status: 503, code: "offline" }),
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
    expect(host.querySelector('[data-testid="mentorship-request"] button')).toBeNull();
    expect(writes).toBe(1);
  });
});
