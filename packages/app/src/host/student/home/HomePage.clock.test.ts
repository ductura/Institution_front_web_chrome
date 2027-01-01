// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { preloadLazyParts } from "../../lazy-part";
import { HomePage } from "./HomePage";
import { homeText as t } from "./messages.hr";
import { HOME_KEY } from "./stored";

beforeAll(() => preloadLazyParts());

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams("") }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("./details", async (original) => ({ ...await original<object>(), useDetails: () => ({ kind: "loading" }) }));
vi.mock("../read/paper", () => ({ paperReader: () => ({ text: async () => null, cover: async () => null }) }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("../read/progress", () => ({ readWorksProgress: async () => null }));
vi.mock("./next-read", () => ({ readReturns: async () => null }));
vi.mock("../courses/read", () => ({ readHomeExtras: async () => null, serverHistory: undefined }));
// The enrolments read is its own concern (enrollments.test.ts); the clock test keeps the task-only list.
vi.mock("../courses/enrollments", () => ({ readEnrollments: async () => null, mergeEnrollments: <T>(courses: T) => courses }));
vi.mock("../read/works", () => ({
  readMyWorks: async () => ({
    kind: "ready", states: new Map(),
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

const row = (id: string) => host.querySelector(`#mz-${id}`)!;
/** The heading the task stands under, and how much time its row says it has. */
const place = (id: string) => [row(id).closest("ul")!.previousElementSibling!.textContent, row(id).lastElementChild!.textContent];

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
    // The title comes first and today's date stands under it; the clock still moves the deadlines.
    expect(host.querySelector("h1")?.previousElementSibling).toBeNull();
    expect(host.querySelector("h1")?.textContent).toBe(t.heading);
    expect(host.querySelector("h1")?.nextElementSibling?.textContent).toBe("Petak, 20. studenoga 2026.");
    expect(place("midnight")).toEqual(["Ovaj tjedan", "sutra"]);
    expect(place("week")).toEqual(["Studeni", "za 8 dana"]);

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(place("midnight")).toEqual(["Ovaj tjedan", "danas"]);

    await act(async () => vi.advanceTimersByTimeAsync(30_000));
    expect(place("midnight")).toEqual(["Rok prošao", "rok je prošao"]);
    expect(place("week")).toEqual(["Studeni", "za 7 dana"]);
    expect(host.querySelector("h1")?.nextElementSibling?.textContent).toBe("Subota, 21. studenoga 2026.");
  });

  it.each(["visibilitychange", "focus", "pageshow"])("refreshes the list on %s without waiting for a tick", async (event) => {
    await open();
    expect(place("midnight")).toEqual(["Ovaj tjedan", "sutra"]);

    // A background/frozen tab can return after its timers stopped running.
    vi.setSystemTime(new Date("2026-11-20T23:00:30.001Z"));
    if (event === "visibilitychange") {
      const visibility = vi.spyOn(document, "visibilityState", "get");
      visibility.mockReturnValue("hidden");
      act(() => document.dispatchEvent(new Event(event)));
      expect(place("midnight")).toEqual(["Ovaj tjedan", "sutra"]);
      visibility.mockReturnValue("visible");
      act(() => document.dispatchEvent(new Event(event)));
    } else {
      act(() => window.dispatchEvent(new Event(event)));
    }
    expect(place("midnight")).toEqual(["Rok prošao", "rok je prošao"]);
    expect(place("week")).toEqual(["Studeni", "za 7 dana"]);
  });
});
