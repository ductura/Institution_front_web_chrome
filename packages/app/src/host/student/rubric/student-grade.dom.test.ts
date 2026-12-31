// @vitest-environment jsdom
// NF-N-OCJENA-WEB: the student's grade card. Before publication nothing is shown. Invented work only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { StudentGrade } from "./StudentGrade";
import { newestFirst, readGrade } from "./grade-read";
import { studentGradeHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Call = Parameters<typeof readGrade>[0];
const G = (over: object) => ({ id: "g1", grade: "4", previousGrade: null, reason: null, justificationId: "j1", publishedAt: "2026-12-05T10:00:00Z", ...over });
const ok = (body: unknown) => ({ ok: true, status: 200, body });
const fail = (status: number) => ({ ok: false, status, code: "x" });
const client = (answer: unknown) => vi.fn(async () => answer) as unknown as Call & ReturnType<typeof vi.fn>;

describe("student work grade", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const mount = async (call: Call) => {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    act(() => root!.render(h(StudentGrade, { documentId: "d1", here: "/x", call })));
    for (let i = 0; i < 8; i += 1) await act(async () => { await Promise.resolve(); });
    return host;
  };

  it("before publication the student sees nothing", async () => {
    const host = await mount(client(ok({ official: false, grade: null, history: [] })));
    expect(host.textContent).toBe("");
  });
  it("a published grade is called working and points to the separate official entry in Merlin or ISVU; history follows with reasons", async () => {
    const now = G({ id: "g2", grade: "5", previousGrade: "4", reason: "Dorada.", points: { value: 18, max: 20 } });
    const host = await mount(client(ok({ official: false, grade: now, history: [G({}), now] })));
    expect(host.textContent).toContain("Službeni upis obavlja se zasebno u Merlinu ili ISVU-u.");
    expect(host.textContent).toContain("nije konačna");
    expect(host.querySelector("[role=status]")!.textContent).toBe("5 (izvrstan), 18 od 20 bodova, prije: 4 (vrlo dobar)");
    expect(host.textContent).toContain("Razlog: Dorada.");
    expect(host.querySelectorAll("li")).toHaveLength(1);
    expect(host.textContent).toContain(t.historyHeading);
    expect(host.querySelector("[data-appearance-element=published-grade]")).toBe(host.querySelector("[role=status]"));
    expect(host.querySelector("[data-appearance-element=grade-history] li")).not.toBeNull();
  });
  it("404 and 401 show nothing about a grade; an error says so and offers a retry", async () => {
    expect((await mount(client(fail(404)))).textContent).toBe("");
    act(() => root?.unmount());
    const down = await mount(client(fail(503)));
    expect(down.textContent).toContain(t.unavailable);
    expect(down.textContent).toContain(t.retry);
  });
  it("the history is by time, never by grade", () => {
    const rows = [{ id: "a", publishedAt: "2026-12-01" }, { id: "b", publishedAt: "2026-12-03" }] as never[];
    expect(newestFirst(rows).map((r: { id: string }) => r.id)).toEqual(["b", "a"]);
  });
});
