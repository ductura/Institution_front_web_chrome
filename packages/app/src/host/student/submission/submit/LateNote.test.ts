// @vitest-environment jsdom
// The editor's note after the deadline: said only when the server's late rule, or the teacher's exception for this
// student, still takes the work; nothing is read before the deadline and a failed read says nothing.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LateNote, untilNext } from "./LateNote";

const ID = "11111111-1111-4111-8111-111111111111";
const DUE = "2026-11-08T22:59:00.000Z";
const UNTIL = "2026-11-12T22:59:00.000Z";
const AFTER = "2026-11-10T12:00:00.000Z";
const calls: string[] = [];
let answers: Record<string, unknown> = {};
vi.mock("../../../../../../../src/client/api", async (actual) => ({
  ...(await actual<object>()),
  createApi: () => async (route: string) => {
    calls.push(route);
    return route in answers ? { ok: true, status: 200, body: answers[route] } : { ok: false, status: 503, code: "unavailable" };
  },
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const rule = (allowed: boolean, untilAt?: string) => ({
  "student.assignment-late-submission.get": { lateSubmissionAllowed: allowed },
  "student.late-exceptions.get": { exceptions: untilAt === undefined ? [] : [{ untilAt }] },
});
let root: Root | null = null;
beforeEach(() => { calls.length = 0; answers = {}; vi.useFakeTimers(); });
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; vi.useRealTimers(); });

async function mount(now: string, extendedDueAt: string | null = null) {
  vi.setSystemTime(new Date(now));
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root?.render(h(LateNote, { assignmentId: ID, workState: "in_progress", dueAt: DUE, extendedDueAt })); await vi.advanceTimersByTimeAsync(0); });
  return () => host.querySelector('[role="note"]')?.textContent ?? null;
}
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("LateNote", () => {
  it("says that a late submission is taken and marked, when the assignment allows it", async () => {
    answers = rule(true);
    expect((await mount(AFTER))()).toMatch(/^Rok je prošao .+\. Zadatak dopušta predaju nakon roka; predaja će biti označena kao predaja nakon roka\.$/);
  });

  it("names the teacher's exception, and stops saying it once the exception has ended", async () => {
    answers = rule(false, UNTIL);
    const note = await mount(AFTER);
    expect(note()).toMatch(/Nastavnik je za Vas iznimno odobrio kasnu predaju do /);
    await pass(Date.parse(UNTIL) - Date.parse(AFTER) + 10);
    expect(note()).toBeNull();
  });

  it("says nothing when the assignment does not take a late submission, or when the rule was not read", async () => {
    answers = rule(false);
    expect((await mount(AFTER))()).toBeNull();
    act(() => root?.unmount());
    answers = {};
    expect((await mount(AFTER))()).toBeNull();
    expect(calls).toHaveLength(4);
  });

  it("reads nothing before the deadline and says it when the deadline passes on the open page", async () => {
    answers = rule(true);
    const note = await mount("2026-11-08T22:58:00.000Z");
    expect(note()).toBeNull();
    expect(calls).toEqual([]);
    await pass(60_010);
    expect(note()).toMatch(/Zadatak dopušta predaju nakon roka/);
    expect(calls).toHaveLength(2);
  });

  it("waits for the student's extended deadline", async () => {
    answers = rule(true);
    const note = await mount("2026-11-12T22:58:00.000Z", UNTIL);
    expect(note()).toBeNull();
    await pass(60_010);
    expect(note()).toMatch(/Zadatak dopušta predaju nakon roka/);
  });
});

describe("untilNext", () => {
  it("is the nearest moment ahead, and null when none is", () => {
    const now = Date.parse(AFTER);
    expect(untilNext([DUE, UNTIL, "2026-11-10T12:00:01.000Z"], now)).toBe(1001);
    expect(untilNext([DUE, null, "nije datum"], now)).toBeNull();
  });
});
