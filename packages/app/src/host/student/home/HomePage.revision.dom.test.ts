// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { HomePage } from "./HomePage";
import { homeText as t } from "./messages.hr";
import { protoDateTime } from "./format";

const { extras, returns } = vi.hoisted(() => ({ extras: vi.fn(), returns: vi.fn() }));
vi.mock("./next-read", () => ({ readReturns: returns, readUnread: async () => [] }));
vi.mock("../courses/read", () => ({ readHomeExtras: extras, serverHistory: undefined }));
vi.mock("../courses/enrollments", () => ({ readEnrollments: async () => null, mergeEnrollments: <T>(courses: T) => courses }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("./Guide", () => ({ Guide: () => null }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("../read/works", () => ({
  readMyWorks: async () => ({
    kind: "ready", states: new Map([["task", "submitted"]]),
    courses: [{ id: "c", name: "Kolegij", assignments: [{ id: "task", title: "Ogledni esej", dueAt: "2025-01-11T13:00:00Z" }] }],
  }),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const workspace = "/aplikacija/student/radni-prostor/task";
const receipt = workspace + "/predaja/potvrda";
const dueAt = "2099-12-11T11:00:00Z";
const first = "2025-01-10T12:00:00Z";
const resubmitted = "2025-01-14T12:00:00Z";
it.each([
  { submittedAt: first, deadline: dueAt, open: true },
  { submittedAt: first, deadline: null, open: true },
  { submittedAt: resubmitted, deadline: dueAt, open: false },
  { submittedAt: null, deadline: dueAt, open: false },
])("aligns the next step and task for submission $submittedAt and revision due $deadline", async ({ submittedAt, deadline, open }) => {
  const host = document.createElement("div");
  const root = createRoot(host);
  returns.mockResolvedValue(new Map([["task", { createdAt: "2025-01-12T12:00:00Z", dueAt: deadline }]]));
  extras.mockResolvedValue({ extensions: new Map(), submitted: submittedAt ? new Map([["task", { submittedAt, afterDeadline: false }]]) : new Map() });
  try {
    await act(async () => root.render(createElement(HomePage)));
    const next = host.querySelector('[data-next-step="dorada"]');
    const row = host.querySelector('[data-return-row="task"]');
    expect(row).not.toBeNull();
    const previous = row?.querySelector(`a[href="${receipt}"]`);
    expect(previous?.textContent).toContain(open ? t.previousReceipt : t.receipt);
    if (!open) {
      expect(next).toBeNull();
      expect(row?.getAttribute("data-kind")).toBe("predano");
      expect(row?.textContent).not.toContain(t.revisionState);
      return;
    }
    expect(next?.textContent).toContain("Ogledni esej");
    expect(row?.textContent).toContain(t.revisionState);
    for (const section of [next, row]) {
      expect(section?.querySelector(`a[href="${workspace}"]`)?.textContent).toContain(t.next.revise);
      expect(section?.textContent).not.toContain("2025");
      if (deadline) expect(section?.textContent).toContain(protoDateTime(deadline));
      else expect(section?.textContent).not.toContain("Rok za doradu");
    }
  } finally {
    act(() => root.unmount());
  }
});

it("waits for the submission time before announcing completion and recovers when the read fails", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  let reject!: (error: Error) => void;
  const pending = new Promise<never>((_, fail) => { reject = fail; });
  returns.mockResolvedValue(new Map([["task", { createdAt: "2025-01-12T12:00:00Z", dueAt }]]));
  extras.mockReturnValue(pending);
  try {
    await act(async () => root.render(createElement(HomePage)));
    expect(host.querySelector("[data-next-step]")).toBeNull();
    expect(host.textContent).not.toContain(t.desk.allDone);
    await act(async () => reject(new Error("Unavailable")));
    expect(host.querySelector("[data-next-step]")).not.toBeNull();
    expect(host.textContent).not.toContain(t.revisionState);
  } finally {
    act(() => root.unmount());
  }
});

it("promotes a single action on a phone and preserves it when filtered, folded or resized", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const media = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", (query: string) => query === "(max-width: 640px)" ? media : Object.assign(new EventTarget(), { matches: false }));
  returns.mockResolvedValue(new Map([["task", { createdAt: "2025-01-12T12:00:00Z", dueAt }]]));
  extras.mockResolvedValue({ extensions: new Map(), submitted: new Map([["task", { submittedAt: first, afterDeadline: false }]]) });
  const action = `a[href="${workspace}"]`;
  const suggestion = '[data-next-step="dorada"]';
  const filter = (text: string) => [...host.querySelectorAll("button")].find(b => b.textContent?.startsWith(text))!;
  const fold = () => act(async () => {
    host.querySelector("summary")!.click();
    await new Promise(resolve => setTimeout(resolve, 15));
  });
  localStorage.clear();
  try {
    await act(async () => root.render(createElement(HomePage)));
    expect(host.querySelectorAll(action)).toHaveLength(1);
    expect(host.querySelector(`li${suggestion} ${action}`)?.textContent).toContain(t.next.revise);
    expect(host.querySelector(`li${suggestion} a[href="${receipt}"]`)).not.toBeNull();
    await fold();
    expect(host.querySelector(`section${suggestion} ${action}`)).not.toBeNull();
    await fold();
    expect(host.querySelectorAll(action)).toHaveLength(1);
    act(() => filter(t.desk.filterWeek).click());
    expect(host.querySelector(`section${suggestion} ${action}`)).not.toBeNull();
    expect(host.querySelector('[data-return-row="task"]')).toBeNull();
    act(() => filter(t.desk.filterAll).click());
    expect(host.querySelector(`li${suggestion} ${action}`)).not.toBeNull();
    act(() => {
      media.matches = false;
      media.dispatchEvent(new Event("change"));
    });
    expect(host.querySelectorAll(action)).toHaveLength(2);
    expect(host.querySelector(`section${suggestion} ${action}`)).not.toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    localStorage.clear();
  }
});
