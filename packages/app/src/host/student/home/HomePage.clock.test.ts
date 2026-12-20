// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomePage } from "./HomePage";
import { homeText as t } from "./messages.hr";
import { HOME_KEY } from "./stored";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams("") }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../courses/read", () => ({ readHomeExtras: async () => null, serverHistory: undefined }));
// The enrolments read is its own concern (enrollments.test.ts); the clock test keeps the task-only list.
vi.mock("../courses/enrollments", () => ({ readEnrollments: async () => null, mergeEnrollments: <T>(courses: T) => courses }));
vi.mock("../read/works", () => ({
  readMyWorks: async () => ({
    kind: "ready",
    courses: [{
      id: "c1", name: "Kolegij",
      assignments: [
        { id: "midnight", title: "Esej", dueAt: "2026-11-20T23:00:00Z", noticeFirst: false },
        { id: "week", title: "Vježba", dueAt: "2026-11-27T23:00:30.001Z", noticeFirst: false },
      ],
    }],
  }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

async function open() {
  await act(async () => root.render(createElement(HomePage)));
}

function weekButton() {
  return [...host.querySelectorAll("button")].find((button) => button.textContent?.startsWith(t.desk.filterWeek));
}

function nearMidnight() {
  return host.querySelector("#po-rok-midnight, #po-rok-n-midnight")?.textContent;
}

describe("the student home clock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T22:59:30Z"));
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    // A returning student: the first-visit guide was closed before, so the page behind it is the subject.
    localStorage.setItem(HOME_KEY, JSON.stringify({ intro: "done" }));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("updates the Zagreb date at midnight and changes the deadline only after it passes", async () => {
    await open();
    // DIZ-ZADACI-SREDINA: the title comes first and today's date stands under it; the clock still moves the deadlines.
    expect(host.querySelector("h1")?.previousElementSibling).toBeNull();
    expect(host.querySelector("h1")?.textContent).toBe(t.heading);
    expect(host.querySelector("h1")?.nextElementSibling?.textContent).toBe("Petak, 20. studenoga 2026.");
    expect(nearMidnight()).not.toContain("Rok je danas");
    expect(nearMidnight()).not.toContain("Rok je prošao");
    expect(weekButton()?.textContent).toBe(t.desk.filterWeek + "1");

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(nearMidnight()).toContain("Rok je danas");
    expect(nearMidnight()).not.toContain("Rok je prošao");

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(nearMidnight()).toContain("Rok je prošao (21. 11.)");
    // STU-TJEDAN-ISTI: a passed deadline leaves „Idućih 7 dana”, and the next one is still beyond the week.
    act(() => weekButton()?.click());
    expect(weekButton()?.textContent).toBe(t.desk.filterWeek + "0");
    expect(host.querySelectorAll("li[data-kind]")).toHaveLength(0);
    expect(host.textContent).toContain(t.desk.noWeek);
    expect(host.querySelector("h1")?.nextElementSibling?.textContent).toBe("Subota, 21. studenoga 2026.");
  });

  it.each(["visibilitychange", "focus", "pageshow"])("refreshes the selected week on %s without waiting for a tick", async (event) => {
    await open();
    act(() => weekButton()?.click());
    expect(host.querySelector("#po-rok-week, #po-rok-n-week")).toBeNull();

    // A background/frozen tab can return after its timers stopped running.
    vi.setSystemTime(new Date("2026-11-20T23:00:30.001Z"));
    if (event === "visibilitychange") {
      const visibility = vi.spyOn(document, "visibilityState", "get");
      visibility.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event(event)));
      expect(host.querySelector("#po-rok-week, #po-rok-n-week")).toBeNull();
      visibility.mockReturnValue("visible");
      act(() => document.dispatchEvent(new Event(event)));
    } else {
      act(() => window.dispatchEvent(new Event(event)));
    }

    // STU-TJEDAN-ISTI: the deadline that came into the week is listed, the one that passed has left it.
    expect(host.querySelector("#po-rok-week, #po-rok-n-week")).not.toBeNull();
    expect(weekButton()?.textContent).toBe(t.desk.filterWeek + "1");
    expect(host.querySelector("#po-rok-midnight, #po-rok-n-midnight")).toBeNull();
  });
});
