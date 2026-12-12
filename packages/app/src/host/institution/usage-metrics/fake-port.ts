// An in-memory server for "Korištenje sustava" (PIL-KORISTENJE-WEB), invented numbers. Tests only.
import { ROLES, STUDENT_STEPS, TEACHER_STEPS, type Count, type UsageCall, type UsageMetrics } from "./contract";

const DAY = 86_400_000;
const START = Date.parse("2026-11-14T00:00:00.000Z");

/** 28 full days; student numbers visible, mentor and "none" hidden (null), the rest small multiples of 5. */
export function demoMetrics(over: { hideAll?: boolean; zero?: boolean } = {}): UsageMetrics {
  const visible = (n: number): Count => (over.hideAll === true ? null : over.zero === true ? 0 : n);
  const base: Record<string, Count> = {
    institution_admin: 0, network_engineer: 0, mentor: null, teacher: 5, student: 0, none: null,
  };
  return {
    asOf: "2026-12-12T03:00:00.000Z",
    minimumGroup: 5,
    active: Array.from({ length: 28 }, (_, i) => ({
      day: new Date(START + i * DAY).toISOString().slice(0, 10),
      byRole: ROLES.map((role) => ({
        role,
        users: over.zero === true ? 0 : role === "student" ? visible(40 + (i % 4) * 5) : role === "teacher" ? visible(base.teacher as number) : over.hideAll === true ? null : base[role] ?? null,
      })),
    })),
    flows: {
      student: STUDENT_STEPS.map((step, i) => ({ step, reached: visible(100 - i * 20), stoppedAfter: over.zero === true ? 0 : i === 3 ? null : visible(20) })),
      teacher: TEACHER_STEPS.map((step, i) => ({ step, reached: visible(60 - i * 10), stoppedAfter: visible(i === 0 ? 10 : 5) })),
    },
  };
}

type Options = { metrics?: unknown; status?: number; code?: string; throws?: boolean };

export function fakeUsageServer(opts: Options = {}) {
  const calls: string[] = [];
  const call: UsageCall = async (id) => {
    calls.push(id);
    if (opts.throws === true) throw new Error("offline");
    if (opts.status !== undefined) return { ok: false as const, status: opts.status, code: opts.code ?? "error" };
    return { ok: true as const, status: 200, body: structuredClone("metrics" in opts ? opts.metrics : demoMetrics()) };
  };
  return { call, calls };
}
