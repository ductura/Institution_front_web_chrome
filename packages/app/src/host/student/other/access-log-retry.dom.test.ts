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
  "student.access-log.get": ok({ entries: [], next: null, continued: false }),
};

describe("the retry of the student's access log", () => {
  let root: Root;
  let host: HTMLDivElement;
  const settle = () => act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((done) => setTimeout(done, 0)); });
  const retry = () => [...host.querySelectorAll("button")].find((b) => b.textContent === t.accessLog.retry);
  const reads = (id: string) => api.asked.filter((asked) => asked === id).length;
  beforeEach(() => { api.asked = []; host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });

  const draft = { assignmentId: A, workId: "55555555-5555-4555-8555-555555555555", state: "in_progress", submittedAt: null, noticeChangedSinceSeen: false };
  it.each([
    { works: [draft], allowed: true },
    { works: [], allowed: false },
    { works: [draft, draft], allowed: false },
    { works: [{ ...draft, assignmentId: "another" }], allowed: false },
    { works: [{ ...draft, noticeChangedSinceSeen: true }], allowed: false },
    { works: [{ ...draft, state: "submitted" }], allowed: false },
  ])("reads the draft log only for one current own work %#", async ({ works, allowed }) => {
    api.answer = (id) => {
      if (id === "student.assignment-work.get") return ok({ assignments: [{ assignmentId: A, workState: "in_progress" }] });
      if (id === "student-work.works.get") return ok({ works });
      return UP[id];
    };
    await act(async () => { root.render(h(AccessLogPage, { assignmentId: A, cursor: null })); });
    await settle();
    expect(reads("student.access-log.get")).toBe(allowed ? 1 : 0);
    expect(reads("evidence.open.post")).toBe(0);
    expect(host.textContent).toContain(allowed ? t.accessLog.empty : t.accessLog.retry);
  });

  it.each(["student.assignment-work.get", "student.access-log.get"])("reads again when %s failed, and says so while it does", async (failing) => {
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
    expect(reads("student.access-log.get")).toBeGreaterThan(0);
    expect(retry()).toBeUndefined();
    expect(host.textContent).not.toContain(t.accessLog.loading);
    expect(host.textContent).toContain(t.accessLog.empty);
  });

  it("stays an honest failure when the second read fails too", async () => {
    api.answer = (id) => (id === "student.access-log.get" ? DOWN : UP[id]);
    await act(async () => { root.render(h(AccessLogPage, { assignmentId: A, cursor: null })); });
    await settle();
    await act(async () => retry()!.click());
    await settle();
    expect(reads("student.access-log.get")).toBe(2);
    expect(retry()).toBeDefined();
    expect(host.textContent).not.toContain(t.accessLog.empty);
  });
});
