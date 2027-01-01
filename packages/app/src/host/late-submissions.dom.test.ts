// @vitest-environment jsdom
// 5-M21: how late a submission was and the rule at its deadline, in the student's and the teacher's history.
// The answers are the server's own contract vectors; invented data only.
import { act, createElement as h, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { stubCall, type LooseReply } from "./shared/api-call-stub";
import type { HistoryRead } from "./student/submission/history/contract";
import MySubmissions, { type LateCall } from "./student/submission/history/MySubmissions";
import SubmissionHistory from "./teacher/submissions/history/SubmissionHistory";
import type { HistoryCall } from "./teacher/submissions/history/contract";
import { ASSIGNMENT, STUDENT } from "./teacher/submissions/history/fake-port";
import { lateBy } from "./shared/late-submissions/late";
import { lateText as t } from "./shared/late-submissions/messages.hr";

vi.mock("./context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Route = "student.late-submissions.get" | "teacher.late-submissions.get";
function vector(route: Route, name: string): LooseReply {
  const found = (vectors as unknown as { route: string; name: string; response: { status: number; body: { code?: string } } }[])
    .find((v) => v.route === route && v.name === name)!.response;
  return found.status === 200 ? { ok: true, status: 200, body: found.body } : { ok: false, status: found.status, code: found.body.code ?? "" };
}
// An older server without the elements and the reflections of a submission.
const NOT_SERVED = { ok: false as const, status: 404, code: "not_found" };
const LATE = (vector("student.late-submissions.get", "late") as { body: { submissions: { submissionId: string }[] } }).body.submissions[0]!.submissionId;
const event = (afterDeadline: boolean) => ({ kind: "submission" as const, id: LATE, submissionId: LATE, attempt: 1, revision: 4, at: "2026-11-02T10:30:01.000Z", afterDeadline });

let root: Root | null = null;
let host: HTMLElement;
beforeEach(() => { host = document.createElement("div"); document.body.append(host); });
afterEach(() => { act(() => root?.unmount()); root = null; host.remove(); });
async function show(node: ReactElement) {
  root ??= createRoot(host);
  await act(async () => { root!.render(node); });
  await act(async () => { for (let i = 0; i < 6; i += 1) await new Promise((r) => setTimeout(r, 0)); });
}
const lines = () => [...host.querySelectorAll("[data-late] p")].map((p) => p.textContent);
const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name);

type Side = { route: Route; show: (answers: LooseReply[], afterDeadline?: boolean) => Promise<() => number> };
const sides: readonly Side[] = [
  { route: "student.late-submissions.get", show: async (answers, afterDeadline = true) => {
    const ask = vi.fn(async () => answers.length > 1 ? answers.shift()! : answers[0]!);
    const read: HistoryRead = { kind: "ready", history: { withdrawalAllowed: false, dueAt: "2026-11-01T22:59:00.000Z", events: [event(afterDeadline)] } };
    const call = stubCall<LateCall>(ask);
    await show(h(MySubmissions, { assignmentId: ASSIGNMENT, historyCall: () => { throw new Error("not asked"); }, lateCall: () => call, contentsCall: () => stubCall(async () => NOT_SERVED), reflectionsCall: () => stubCall(async () => NOT_SERVED), read, receiptHref: "/", onRetry: () => undefined }));
    return () => ask.mock.calls.length;
  } },
  { route: "teacher.late-submissions.get", show: async (answers, afterDeadline = true) => {
    const ask = vi.fn(async () => answers.length > 1 ? answers.shift()! : answers[0]!);
    const call = stubCall<HistoryCall>(async (id) => id === "teacher.late-submissions.get" ? ask()
      : id === "teacher.submission-contents.get" || id === "teacher.submission-reflections.get" ? NOT_SERVED
      : { ok: true, status: 200, body: { events: [{ ...event(afterDeadline), receipt: null }] } });
    await show(h(SubmissionHistory, { call, assignmentId: ASSIGNMENT, studentId: STUDENT }));
    return () => ask.mock.calls.length;
  } },
];

describe.each(sides)("$route", ({ route, show: open }) => {
  it("shows the lateness, the rule at the deadline and its consequence", async () => {
    await open([vector(route, "late")]);
    expect(lines()).toEqual([
      expect.stringMatching(/^Predano 11 sati i 31 minutu nakon roka\. Rok: 0?1\. ?11\. ?2026\. u 23:59\.$/),
      expect.stringMatching(/^Pravilo zapisano .*\d: predaja nakon roka je dopuštena\.$/),
      "Posljedica: Nastavnik može dati manje bodova.",
    ]);
  });

  it("says that no rule was recorded, and that late submissions were not allowed", async () => {
    const body = (vector(route, "late") as { body: { submissions: { rule: object }[] } }).body;
    const withRule = (rule: object | null) => ({ ok: true as const, status: 200, body: { ...body, submissions: [{ ...body.submissions[0]!, rule }] } });
    await open([withRule(null)]);
    expect(lines()).toHaveLength(2);
    expect(lines()[1]).toBe(t.noRule);
    act(() => root!.unmount()); root = null;
    await open([withRule({ ...body.submissions[0]!.rule, lateSubmissionAllowed: false, consequence: null })]);
    expect(lines()).toHaveLength(2);
    expect(lines()[1]).toContain("predaja nakon roka nije dopuštena");
  });

  it("asks nothing while no submission is after the deadline", async () => {
    const asked = await open([vector(route, "late")], false);
    expect(asked()).toBe(0);
    expect(lines()).toEqual([]);
  });

  it("stays as it was with an older server", async () => {
    await open([vector(route, "not-found")]);
    expect(lines()).toEqual([]);
    expect(host.textContent).toContain("nakon roka");
    expect(host.querySelector("[role=alert]")).toBeNull();
  });

  it("says when it cannot be read, also for a malformed answer, and reads it again", async () => {
    const asked = await open([vector(route, "unavailable"), { ok: true, status: 200, body: { submissions: [{}] } }, vector(route, "late")]);
    expect(host.textContent).toContain(t.unavailable);
    const again = async () => { await act(async () => { button(t.retry)!.click(); await new Promise((r) => setTimeout(r, 5)); }); };
    await again();
    expect(host.textContent).toContain(t.unavailable);
    await again();
    expect(asked()).toBe(3);
    expect(host.textContent).not.toContain(t.unavailable);
    expect(lines()).toHaveLength(3);
  });

  it("says that the sign-in has ended, apart from a failed read", async () => {
    await open([vector(route, "unauthorized")]);
    expect(host.querySelector("[role=alert]")?.textContent).toBe(t.signedOut);
  });
});

it("tells the teacher that hidden names withhold the lateness", async () => {
  await sides[1]!.show([vector("teacher.late-submissions.get", "names-hidden")]);
  expect(host.textContent).toContain(t.withheld);
  expect(lines()).toEqual([]);
});

it.each([
  [1, "manje od minute"], [59, "manje od minute"], [60, "1 minutu"], [119, "1 minutu"], [180, "3 minute"], [660, "11 minuta"],
  [3600, "1 sat"], [7320, "2 sata i 2 minute"], [18_060, "5 sati i 1 minutu"], [86_399, "23 sata i 59 minuta"],
  [86_400, "1 dan"], [183_600, "2 dana i 3 sata"], [21 * 86_400 + 3600, "21 dan i 1 sat"],
] as const)("%i seconds late reads as %s", (seconds, words) => { expect(lateBy(seconds)).toBe(words); });
