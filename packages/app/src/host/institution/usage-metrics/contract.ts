// "Korištenje sustava" (PIL-KORISTENJE-WEB; Daniel 11. 12. 2026, OQ-1 to OQ-4). One read, from the contract extract
// (src/client/migration-contracts.generated.json):
//   institution.usage-metrics.get -> 200 { asOf, minimumGroup: 5, active: 28 days x 6 roles, flows: { student, teacher } }
// A count is 0, a multiple of 5 (rounded by the server), or null: a group below the minimum, hidden by the server.
// null is never shown as 0 and never turned into a share. Only the institution administrator may read it.
import type { Input } from "../../../../../../src/client/api";
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";

export const ROLES = ["institution_admin", "network_engineer", "mentor", "teacher", "student", "none"] as const;
export type UsageRole = (typeof ROLES)[number];
export const STUDENT_STEPS = ["signed_in", "opened_assignment", "writing", "submitted"] as const;
export const TEACHER_STEPS = ["submitted", "reviewed", "feedback", "graded"] as const;
export type StudentStep = (typeof STUDENT_STEPS)[number];
export type TeacherStep = (typeof TEACHER_STEPS)[number];

/** A count as the server sends it: null means "below the minimum group", hidden. */
export type Count = number | null;
export type DayRow = { readonly day: string; readonly byRole: readonly { readonly role: UsageRole; readonly users: Count }[] };
export type FlowRow<S extends string> = { readonly step: S; readonly reached: Count; readonly stoppedAfter: Count };
export type UsageMetrics = {
  readonly asOf: string;
  readonly minimumGroup: 5;
  readonly active: readonly DayRow[];
  readonly flows: { readonly student: readonly FlowRow<StudentStep>[]; readonly teacher: readonly FlowRow<TeacherStep>[] };
};

export type UsageCall = (
  id: "institution.usage-metrics.get",
  input: Input<"institution.usage-metrics.get">,
) => Promise<{ ok: true; status: number; body?: unknown } | { ok: false; status: number; code: string }>;

/** Why the numbers are not shown; each has its own text on the page, never a raw server code. */
export type UsageRefusal = "signedOut" | "denied" | "unavailable";
export type UsageRead = { readonly kind: "ready"; readonly metrics: UsageMetrics } | { readonly kind: UsageRefusal };

const COUNT: Schema = {
  anyOf: [{ const: 0 }, { type: "integer", minimum: 5, maximum: 2147483645, multipleOf: 5 }, { type: "null" }],
};
const oneOf = (values: readonly string[]): Schema => ({ anyOf: values.map((value): Schema => ({ const: value })) });
const flow = (steps: readonly string[]): Schema => ({
  type: "array", minItems: 4, maxItems: 4,
  items: { type: "object", additionalProperties: false, required: ["step", "reached", "stoppedAfter"],
    properties: { step: oneOf(steps), reached: COUNT, stoppedAfter: COUNT } },
});
const SCHEMA: Schema = {
  type: "object", additionalProperties: false, required: ["asOf", "minimumGroup", "active", "flows"],
  properties: {
    asOf: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$" },
    minimumGroup: { const: 5 },
    active: {
      type: "array", minItems: 28, maxItems: 28,
      items: { type: "object", additionalProperties: false, required: ["day", "byRole"], properties: {
        day: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
        byRole: { type: "array", minItems: 6, maxItems: 6, items: { type: "object", additionalProperties: false, required: ["role", "users"], properties: { role: oneOf(ROLES), users: COUNT } } },
      } },
    },
    flows: { type: "object", additionalProperties: false, required: ["student", "teacher"], properties: { student: flow(STUDENT_STEPS), teacher: flow(TEACHER_STEPS) } },
  },
};

const refusal = (status: number): UsageRefusal => (status === 401 ? "signedOut" : status === 403 ? "denied" : "unavailable");

/** The numbers, or why not. An answer outside the contract, or a repeated day, role or step, is unusable as a whole. */
export async function readUsageMetrics(call: UsageCall): Promise<UsageRead> {
  try {
    const result = await call("institution.usage-metrics.get", { params: undefined, query: {}, body: undefined });
    if (!result.ok) return { kind: refusal(result.status) };
    if (result.status !== 200 || !matchesSchema(SCHEMA, result.body)) return { kind: "unavailable" };
    const metrics = result.body as UsageMetrics;
    const distinct = (items: readonly string[]) => new Set(items).size === items.length;
    if (!distinct(metrics.active.map((row) => row.day))) return { kind: "unavailable" };
    if (metrics.active.some((row) => !distinct(row.byRole.map((entry) => entry.role)))) return { kind: "unavailable" };
    if (!distinct(metrics.flows.student.map((row) => row.step)) || !distinct(metrics.flows.teacher.map((row) => row.step))) return { kind: "unavailable" };
    const days = [...metrics.active].sort((a, b) => (a.day < b.day ? -1 : 1));
    return { kind: "ready", metrics: { ...metrics, active: days } };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The series of one role over the 28 days; null stays null (hidden), never 0. */
export function seriesOf(metrics: UsageMetrics, role: UsageRole): Count[] {
  return metrics.active.map((day) => day.byRole.find((entry) => entry.role === role)?.users ?? null);
}

const everyCount = (metrics: UsageMetrics): Count[] => [
  ...metrics.active.flatMap((day) => day.byRole.map((entry) => entry.users)),
  ...[...metrics.flows.student, ...metrics.flows.teacher].flatMap((row) => [row.reached, row.stoppedAfter]),
];

/** Every count of the answer is hidden: nothing to draw. */
export const allHidden = (metrics: UsageMetrics): boolean => everyCount(metrics).every((count) => count === null);

/** Nothing was counted: every count is explicitly 0. A hidden (null) count may hide people, so it is never "nothing". */
export const nothingCounted = (metrics: UsageMetrics): boolean => everyCount(metrics).every((count) => count === 0);
