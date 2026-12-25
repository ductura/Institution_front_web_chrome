// @vitest-environment jsdom
// ARH-G5: "Pokušaj ponovno" on the student's access log reads the log again. As a link to the page's own address it
// read nothing, because the router was already there. Invented ids and names only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { studentHostHr as t } from "../i18n/messages.hr.ts";

const A = "33333333-3333-4333-8333-333333333333";
type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const DOWN: Answer = { ok: false, status: 503, code: "unavailable" };
const api = vi.hoisted(() => ({ answer: (_id: string): unknown => null, asked: [] as string[] }));
vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  notFound: () => { throw new Error("notFound"); },
}));
vi.mock("../../../../../../src/client/api.ts", async (actual) => ({
  ...(await actual<object>()),
  createApi: () => async (id: string) => { api.asked.push(id); return api.answer(id); },
}));
vi.mock("../../../../../../src/components/editor/mentor/work-state/submitted-work-read.ts", async (actual) => ({
  ...(await actual<object>()),
  readSubmittedWork: async () => ({ kind: "potvrdeno", receipt: { payload: { documentId: "44444444-4444-4444-8444-444444444444" } } }),
}));

const { AccessLogPage } = await import("./index");
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ok = (body: unknown): Answer => ({ ok: true, status: 200, body });
const UP: Record<string, Answer> = {
  "student.assignments.get": ok({ courses: [{ id: "c", name: "Kolegij", assignments: [{ id: A, title: "Esej", dueAt: null, noticeFirst: false }] }] }),
  "student.mentored-assignments.get": ok({ assignments: [] }),
  "student.assignment-work.get": ok({ assignments: [{ assignmentId: A, workState: "submitted" }] }),
  "work.access.get": ok({ days: [], next: null, continued: false }),
};

describe("the retry of the student's access log", () => {
  let root: Root;
  let host: HTMLDivElement;
  const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((done) => setTimeout(done, 0)); });
  const retry = () => [...host.querySelectorAll("button")].find((b) => b.textContent === t.accessLog.retry);
  const reads = (id: string) => api.asked.filter((asked) => asked === id).length;
  beforeEach(() => { api.asked = []; host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  it.each(["student.assignment-work.get", "work.access.get"])("reads again when %s failed, and says so while it does", async (failing) => {
    let down = true;
    api.answer = (id) => (down && id === failing ? DOWN : UP[id]);
    await act(async () => { root.render(h(AccessLogPage, { assignmentId: A, cursor: null })); });
    await settle();
    expect(retry()).toBeDefined();
    const before = reads(failing);
    down = false;
    act(() => retry()!.click());
    expect(host.textContent).toContain(t.accessLog.loading);
    expect(retry()).toBeUndefined();
    await settle();
    expect(reads(failing)).toBe(before + 1);
    expect(reads("work.access.get")).toBeGreaterThan(0);
    expect(retry()).toBeUndefined();
    expect(host.textContent).not.toContain(t.accessLog.loading);
    expect(host.textContent).toContain(t.accessLog.empty);
  });

  // OC-84: the log of a work being written was never read; the page always said it could not be loaded.
  it("reads the log of a work in progress, from the student's own list, whatever its notice says now", async () => {
    const row = { assignmentId: A, workId: "izmisljeni-rad-0001", state: "in_progress", submittedAt: null, noticeChangedSinceSeen: true };
    const draft = (works: unknown[]): Record<string, unknown> => ({ ...UP,
      "student.assignment-work.get": ok({ assignments: [{ assignmentId: A, workState: "in_progress" }] }),
      "student-work.works.get": ok({ works }) });
    api.answer = (id) => draft([row])[id];
    await act(async () => { root.render(h(AccessLogPage, { assignmentId: A, cursor: null })); });
    await settle();
    expect(reads("work.access.get")).toBe(1);
    expect(host.textContent).toContain(t.accessLog.empty);
    act(() => root.unmount()); root = createRoot(host); api.asked = [];
    api.answer = (id) => draft([row, { ...row, workId: "izmisljeni-rad-0002" }])[id];
    await act(async () => { root.render(h(AccessLogPage, { assignmentId: A, cursor: null })); });
    await settle();
    expect(reads("work.access.get")).toBe(0);
    expect(retry()).toBeDefined();
  });

  it("stays an honest failure when the second read fails too", async () => {
    api.answer = (id) => (id === "work.access.get" ? DOWN : UP[id]);
    await act(async () => { root.render(h(AccessLogPage, { assignmentId: A, cursor: null })); });
    await settle();
    await act(async () => retry()!.click());
    await settle();
    expect(reads("work.access.get")).toBe(2);
    expect(retry()).toBeDefined();
    expect(host.textContent).not.toContain(t.accessLog.empty);
  });
});
