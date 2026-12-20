// @vitest-environment jsdom
// STE-TJE-1: "Dodaj termin pisanja" from an empty day of Moj tjedan.
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { TaskRow } from "./model";
import { MAX_STEPS, type Step } from "./plan";
import { installFakePlanServer, settlePlans, type FakePlanServer } from "./plan-fake.test-support";
import { refreshPlan, setPlanClient } from "./plan-store";
import { homeText } from "./messages.hr";
import { addWritingSession, opensSession, sessionTargets, withSession } from "./writing-session";

const A = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81";
const B = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d82";
const C = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d83";
const D = "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d84";
const row = (id: string, dueAt: string, extra: Partial<TaskRow> = {}): TaskRow => ({
  id, title: `Zadatak ${id.slice(-2)}`, course: "Probni kolegij", dueAt, kind: "zadatak", extended: false, practice: false, ...extra,
} as unknown as TaskRow);

describe("opensSession", () => {
  const empty = { day: "2026-12-18", deadlines: [], steps: [] };
  it("opens only on an empty day from today on", () => {
    expect(opensSession(empty, "2026-12-16")).toBe(true);
    expect(opensSession(empty, "2026-12-18")).toBe(true);
    expect(opensSession(empty, "2026-12-19")).toBe(false);
    expect(opensSession({ ...empty, deadlines: [{ row: row(A, "2026-12-18T10:00:00Z") }] }, "2026-12-16")).toBe(false);
    expect(opensSession({ ...empty, steps: [{ row: row(A, "2026-12-20T10:00:00Z"), step: { id: "s1", text: "x", done: false } }] }, "2026-12-16")).toBe(false);
  });
});

describe("sessionTargets", () => {
  it("offers the tasks still written whose deadline is that day or later, nearest first", () => {
    const rows = [
      row(A, "2026-12-23T10:00:00Z"),
      row(B, "2026-12-18T22:00:00Z", { kind: "rad" }), // 18 Dec 23:00 in Zagreb: the same day still counts
      row(C, "2026-12-17T10:00:00Z"), // before the day
      row(D, "nije datum"),
      row("x1", "2026-12-30T10:00:00Z"), // not kept on the server
      row("8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d85", "2026-12-30T10:00:00Z", { kind: "predano" }),
      row("8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d86", "2026-12-30T10:00:00Z", { kind: "obavijest" }),
      row("8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d87", "2026-12-30T10:00:00Z", { unknown: true }),
    ];
    const full: Step[] = Array.from({ length: MAX_STEPS }, (_, i) => ({ id: `s${i + 1}`, text: "Korak", done: false }));
    const targets = sessionTargets(rows, new Map([[A, full]]), "2026-12-18");
    expect(targets.map((t) => [t.row.id, t.full])).toEqual([[B, false], [A, true], [D, false]]);
  });
});

describe("withSession", () => {
  it("adds one step on the day, and nothing for an empty text, a full plan or an unreal day", () => {
    const steps: Step[] = [{ id: "s1", text: "Literatura", done: false }];
    expect(withSession(steps, "  Uvod  ", "2026-12-18")).toEqual([...steps, { id: "s2", text: "Uvod", done: false, day: "2026-12-18" }]);
    expect(withSession(steps, "   ", "2026-12-18")).toEqual(steps);
    expect(withSession(steps, "Uvod", "2026-02-30")).toEqual(steps);
    const full: Step[] = Array.from({ length: MAX_STEPS }, (_, i) => ({ id: `s${i + 1}`, text: "Korak", done: false }));
    expect(withSession(full, "Uvod", "2026-12-18")).toEqual(full);
  });
});

describe("addWritingSession", () => {
  let server: FakePlanServer;
  beforeEach(() => { window.localStorage.clear(); server = installFakePlanServer(); });
  afterEach(() => setPlanClient(null));

  it("writes the session on the task's plan as the server keeps it", async () => {
    server.seed(A, [{ id: "s1", text: "Literatura", done: false, day: "2026-12-15" }]);
    await refreshPlan(A);
    await settlePlans();
    await addWritingSession(A, "2026-12-18", homeText.week.session.defaultText);
    await settlePlans();
    expect(server.steps(A)).toEqual([
      { id: "s1", text: "Literatura", done: false, day: "2026-12-15" },
      { id: "s2", text: "Termin pisanja", done: false, day: "2026-12-18" },
    ]);
  });
});
