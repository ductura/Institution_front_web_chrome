// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { HomePage } from "./HomePage";
import { homeText as t } from "./messages.hr";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../courses/read", () => ({ readHomeExtras: async () => null, serverHistory: undefined }));
vi.mock("./read", () => ({
  readHomeAssignments: async () => ({
    kind: "ready",
    states: new Map(),
    ownerByAssignment: new Map(),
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
  return host.querySelector("#po-rok-midnight")?.textContent;
}

describe("the student home clock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-20T22:59:30Z"));
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("updates the Zagreb date at midnight and changes the deadline only after it passes", async () => {
    await open();
    expect(host.querySelector("h1")?.previousElementSibling?.textContent).toBe("20. 11. 2026.");
    expect(nearMidnight()).not.toContain("Rok je danas");
    expect(nearMidnight()).not.toContain("Rok je prošao");
    expect(weekButton()?.textContent).toBe(t.desk.filterWeek + "1");

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(host.querySelector("h1")?.previousElementSibling?.textContent).toBe("21. 11. 2026.");
    expect(nearMidnight()).toContain("Rok je danas");
    expect(nearMidnight()).not.toContain("Rok je prošao");

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(nearMidnight()).toContain("Rok je prošao 21. 11. 2026.");
    expect(weekButton()?.textContent).toBe(t.desk.filterWeek + "1");
  });

  it.each(["visibilitychange", "focus", "pageshow"])("refreshes the selected week on %s without waiting for a tick", async (event) => {
    await open();
    act(() => weekButton()?.click());
    expect(host.querySelector("#po-rok-week")).toBeNull();

    // A background/frozen tab can return after its timers stopped running.
    vi.setSystemTime(new Date("2026-11-20T23:00:30.001Z"));
    if (event === "visibilitychange") {
      const visibility = vi.spyOn(document, "visibilityState", "get");
      visibility.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event(event)));
      expect(host.querySelector("#po-rok-week")).toBeNull();
      visibility.mockReturnValue("visible");
      act(() => document.dispatchEvent(new Event(event)));
    } else {
      act(() => window.dispatchEvent(new Event(event)));
    }

    expect(host.querySelector("#po-rok-week")).not.toBeNull();
    expect(weekButton()?.textContent).toBe(t.desk.filterWeek + "2");
    expect(nearMidnight()).toContain("Rok je prošao");
  });
});
