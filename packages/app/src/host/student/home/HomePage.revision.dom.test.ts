// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, expect, it, vi } from "vitest";
import { preloadLazyParts } from "../../lazy-part";
import { HomePage } from "./HomePage";
import { homeText as t } from "./messages.hr";
import { shortDateTime } from "./format";

beforeAll(() => preloadLazyParts());

const { extras, returns } = vi.hoisted(() => ({ extras: vi.fn(), returns: vi.fn() }));
vi.mock("./next-read", () => ({ readReturns: returns }));
vi.mock("../courses/read", () => ({ readHomeExtras: extras, serverHistory: undefined }));
vi.mock("./details", async (original) => ({ ...await original<object>(), useDetails: () => ({ kind: "loading" }) }));
vi.mock("../read/paper", () => ({ paperReader: () => ({ text: async () => null, cover: async () => null }) }));
vi.mock("../read/progress", () => ({ readWorksProgress: async () => null }));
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
    const row = host.querySelector("#mz-task");
    const task = host.querySelector("#mz-zadatak");
    const step = host.querySelector('[data-next-step="dorada"]');
    const previous = task?.querySelector(`a[href="${receipt}"]`);
    if (!open) {
      expect(step).toBeNull();
      // The work is among the submitted ones, and its receipt opens from there.
      expect(row).toBeNull();
      const sent = [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(t.mz.tabs.sent))!;
      expect(sent.textContent).toContain("1");
      await act(async () => sent.click());
      expect(host.querySelector(`#mz-zadatak a[href="${receipt}"]:not([aria-hidden])`)?.textContent).toContain(t.mz.actions.sent);
      expect(host.textContent).not.toContain(t.mz.onRevision);
      return;
    }
    expect(previous?.textContent).toContain(t.previousReceipt);
    expect(row?.textContent).toContain("Ogledni esej");
    expect(row?.textContent).toContain(t.mz.onRevision);
    expect(step?.textContent).toContain("Ogledni esej");
    expect(task?.querySelectorAll(`a[href="${workspace}"]:not([aria-hidden])`)).toHaveLength(1);
    expect(task?.querySelector(`a[href="${workspace}"]:not([aria-hidden])`)?.textContent).toContain(t.revise);
    // The assignment's own passed deadline is nowhere; only the revision's, when the teacher set one.
    expect(task?.querySelector("h2")?.parentElement?.nextElementSibling?.textContent?.replace(/^Još \d+ dana?/, "")).toBe(deadline
      ? `${t.mz.due.revision}, petak, ${shortDateTime(deadline)}` : `${t.mz.noDue}${t.revisionState.toLowerCase()}`);
  } finally {
    act(() => root.unmount());
  }
});

it("waits for the submission time before saying that all is handed in and recovers when the read fails", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  let reject!: (error: Error) => void;
  const pending = new Promise<never>((_, fail) => { reject = fail; });
  returns.mockResolvedValue(new Map([["task", { createdAt: "2025-01-12T12:00:00Z", dueAt }]]));
  extras.mockReturnValue(pending);
  try {
    await act(async () => root.render(createElement(HomePage)));
    expect(host.querySelector("[data-next-step]")).toBeNull();
    expect(host.textContent).not.toContain(t.mz.allSent);
    await act(async () => reject(new Error("Unavailable")));
    expect(host.querySelector("[data-next-step]")).toBeNull();
    expect(host.textContent).toContain(t.mz.allSent);
    expect(host.textContent).not.toContain(t.mz.onRevision);
  } finally {
    act(() => root.unmount());
  }
});

it("opens on the returned work on a phone too, with one action, and keeps it through a search and a wider window", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const media = Object.assign(new EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", (query: string) => query === "(max-width: 899.98px)" ? media : Object.assign(new EventTarget(), { matches: false }));
  returns.mockResolvedValue(new Map([["task", { createdAt: "2025-01-12T12:00:00Z", dueAt }]]));
  extras.mockResolvedValue({ extensions: new Map(), submitted: new Map([["task", { submittedAt: first, afterDeadline: false }]]) });
  const action = `a[href="${workspace}"]:not([aria-hidden])`;
  try {
    await act(async () => root.render(createElement(HomePage)));
    expect(host.querySelectorAll(action)).toHaveLength(1);
    expect(host.querySelector(`li [data-next-step="dorada"] ${action}`)?.textContent).toContain(t.revise);
    const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "esej");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(host.querySelectorAll(action)).toHaveLength(1);
    act(() => { media.matches = false; media.dispatchEvent(new Event("change")); });
    expect(host.querySelectorAll(action)).toHaveLength(1);
    expect(host.querySelector(`li ${action}`)).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
