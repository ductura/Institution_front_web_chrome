// @vitest-environment jsdom
// The deadlines calendar page mounted in jsdom with a test double for the works read. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { homeText } from "../home/messages.hr";
import { deadlinesCalendarText as t } from "./messages.hr";

const works = vi.hoisted(() => vi.fn());
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../../src/client/api.ts", async (original) => ({ ...(await original<object>()), createApi: vi.fn(() => ({})), signInHref: (next: string) => `/prijava?next=${next}` }));
vi.mock("../../../../../../src/components/student/mentored-assignments.ts", () => ({ withMentoredAssignments: (call: unknown) => call }));
vi.mock("../read/works.ts", () => ({ readMyWorks: works }));
const { default: DeadlinesCalendarPage } = await import("./DeadlinesCalendarPage");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const READY = {
  kind: "ready",
  courses: [{ id: "c1", name: "Izmišljeni kolegij", assignments: [{ id: "a1", title: "Esej o izmišljenom vrtu", dueAt: "2099-12-15T22:59:00.000Z", noticeFirst: false }] }],
  states: new Map(),
};

describe("DeadlinesCalendarPage in the browser", () => {
  let root: Root | undefined;
  let host: HTMLDivElement;
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); works.mockReset(); });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const render = async () => { await act(async () => { root?.render(h(DeadlinesCalendarPage)); }); };
  const weekLinks = () => host.querySelectorAll('a[href="/aplikacija/student/moj-tjedan"]');
  const buttons = () => [...host.querySelectorAll("button")].map((b) => b.textContent);

  it("shows the heading, the lead and the export button once the works are read", async () => {
    works.mockResolvedValue(READY);
    await render();
    expect(host.querySelector("h1")?.textContent).toBe(t.title);
    expect(host.textContent).toContain(t.lead);
    expect(buttons()).toContain(homeText.icsButton);
    expect(weekLinks()).toHaveLength(1);
  });

  it("offers a single way to the week even when there are no deadlines to export", async () => {
    works.mockResolvedValue({ ...READY, courses: [] });
    await render();
    expect(host.querySelector("button")?.getAttribute("aria-disabled")).toBe("true");
    expect(weekLinks()).toHaveLength(1);
    expect(weekLinks()[0]?.textContent).toContain("Moj tjedan");
    expect(host.querySelector('a[href="/aplikacija/student/moji-zadaci"]')).not.toBeNull();
  });

  it.each(["denied", "signedOut"])("omits the week link when the read is %s", async kind => {
    works.mockResolvedValue({ kind });
    await render();
    expect(weekLinks()).toHaveLength(0);
  });

  it("says it is loading while the read is open", async () => {
    works.mockReturnValue(new Promise(() => undefined));
    await render();
    expect(weekLinks()).toHaveLength(0);
    expect(host.querySelector("[aria-busy='true'][role='status']")?.textContent).toBe(homeText.loading);
  });

  it("offers a new read when the works are unavailable", async () => {
    works.mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce(READY);
    await render();
    expect(host.querySelector("[role='alert']")).not.toBeNull();
    expect(weekLinks()).toHaveLength(0);
    const retry = [...host.querySelectorAll("button")].find((b) => b.textContent === homeText.retry)!;
    await act(async () => { retry.click(); });
    expect(buttons()).toContain(homeText.icsButton);
    expect(weekLinks()).toHaveLength(1);
  });
});
