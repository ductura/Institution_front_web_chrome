// NF-KOL-TJEDNI-WEB: the five calls of the weekly plan, only through src/client (the contract of NF-KOL-TJEDNI-SRV).
// A failed read is never an empty plan, and a write is "saved" only when the answer is the plan with the change in it.
import { sendWithKey } from "../../../shared/actions/request-key";
import type { ApiCall } from "../../../shared/api-call";
import { createApi, type Input } from "../../../../../../../src/client/api";
import { writeOutcome } from "../../../shared/actions/write-outcome";
import type { MaterialKind, WeekBody, WeeklyPlan } from "./model";

/** The one call the port needs; the real client by default, a recorded one in tests. */
export type PlanCall = ApiCall<"student.course-weekly-plan.get" | "teacher.course-weekly-plan.get" | "teacher.course-week-materials.post" | WriteOp>;
type WriteOp = "teacher.course-week.put" | "teacher.course-week-materials.delete";

export type PlanRead =
  | { kind: "ready"; plan: WeeklyPlan }
  | { kind: "signedOut" } | { kind: "forbidden" } | { kind: "missing" } | { kind: "unavailable" };
export type PlanWrite =
  | { kind: "saved"; plan: WeeklyPlan }
  | { kind: "signedOut" | "forbidden" | "missing" | "invalid" | "unconfirmed" };

export type Role = "student" | "teacher";

const real: PlanCall = (id, input) => createApi()(id, input);
const NO = { query: undefined } as const;

function failure(reply: { status: number; code?: string } | null | undefined): "signedOut" | "forbidden" | "missing" | "invalid" | "unconfirmed" {
  if (reply === null || reply === undefined || typeof reply !== "object") return "unconfirmed";
  if (reply.code === "session_expired" || reply.status === 401) return "signedOut";
  if (reply.status === 403) return "forbidden";
  if (reply.status === 404) return "missing";
  return writeOutcome({ ok: false, status: reply.status, code: reply.code ?? "unexpected" }).kind === "unconfirmed" ? "unconfirmed" : "invalid";
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The answer is trusted only when it is the plan of the course asked for, with each week once. */
export function isPlanOf(courseId: string, body: unknown): body is WeeklyPlan {
  const p = body as Partial<WeeklyPlan> | null;
  if (p === null || typeof p !== "object" || !Array.isArray(p.weeks) || typeof p.courseId !== "string") return false;
  if (p.courseId.toLowerCase() !== courseId.toLowerCase() && ID.test(courseId)) return false;
  const numbers = p.weeks.map((w) => w?.weekNumber);
  return numbers.every((n) => Number.isInteger(n)) && new Set(numbers).size === numbers.length
    && p.weeks.every((w) => Array.isArray(w.materials) && Array.isArray(w.assignments));
}

export async function readPlan(role: Role, courseId: string, call: PlanCall = real): Promise<PlanRead> {
  const id = role === "teacher" ? "teacher.course-weekly-plan.get" : "student.course-weekly-plan.get";
  const reply = await call(id, { params: { courseId }, ...NO, body: undefined }).catch(() => null);
  if (reply?.ok) return isPlanOf(courseId, reply.body) ? { kind: "ready", plan: reply.body } : { kind: "unavailable" };
  const k = failure(reply);
  return k === "invalid" || k === "unconfirmed" ? { kind: "unavailable" } : { kind: k };
}

async function write<Id extends WriteOp>(courseId: string, id: Id, input: Input<Id>, call: PlanCall): Promise<PlanWrite> {
  const reply = await call(id, input).catch(() => null);
  if (reply?.ok) return isPlanOf(courseId, reply.body) ? { kind: "saved", plan: reply.body } : { kind: "unconfirmed" };
  return { kind: failure(reply) };
}

/** teacher.course-week.put: a success only when the week asked for is in the answer. */
export async function saveWeek(courseId: string, weekNumber: number, body: WeekBody, call: PlanCall = real): Promise<PlanWrite> {
  const r = await write(courseId, "teacher.course-week.put", { params: { courseId, weekNumber: String(weekNumber) }, ...NO, body }, call);
  return r.kind === "saved" && !r.plan.weeks.some((w) => w.weekNumber === weekNumber) ? { kind: "unconfirmed" } : r;
}

export type MaterialUpload = { kind: MaterialKind; title: string; fileName: string | null; fileBase64: string | null; url: string | null };
/**
 * teacher.course-week-materials.post with its requestKey (ARH-S9b): added only when the material is in the answer. The
 * same upload after a lost answer repeats the same write.
 */
export async function addMaterial(courseId: string, weekNumber: number, body: MaterialUpload, call: PlanCall = real): Promise<PlanWrite> {
  const added = (plan: unknown): plan is WeeklyPlan => isPlanOf(courseId, plan)
    && (plan.weeks.find((w) => w.weekNumber === weekNumber)?.materials.some((m) => m.title === body.title && m.kind === body.kind) ?? false);
  const out = await sendWithKey(`teacher.course-week-materials.post:${courseId}:${weekNumber}`, body, (requestKey) =>
    call("teacher.course-week-materials.post", { params: { courseId, weekNumber: String(weekNumber) }, ...NO, body: { ...body, requestKey } }), { expected: (r) => added(r.body) });
  if (out.kind === "done" && added(out.result.body)) return { kind: "saved", plan: out.result.body };
  if (out.kind !== "refused" || (out.unconfirmed && out.status !== 401)) return { kind: "unconfirmed" };
  // A refusal with no lost answer before it says the material was not written, so a status without its own text is "not added", never "unknown".
  const kind = failure(out);
  return { kind: kind === "unconfirmed" ? "invalid" : kind };
}

/** teacher.course-week-materials.delete: a success only when the material is gone from the answer. */
export async function removeMaterial(courseId: string, materialId: string, call: PlanCall = real): Promise<PlanWrite> {
  const r = await write(courseId, "teacher.course-week-materials.delete", { params: { courseId, materialId }, ...NO, body: undefined }, call);
  return r.kind === "saved" && r.plan.weeks.some((w) => w.materials.some((m) => m.materialId === materialId)) ? { kind: "unconfirmed" } : r;
}

export const planPort = { read: readPlan, saveWeek, addMaterial, removeMaterial };
export type PlanPort = typeof planPort;

/** The bytes of a chosen file as base64 (no data-URL prefix); null when it cannot be read. */
export async function fileToBase64(file: Pick<File, "arrayBuffer">): Promise<string | null> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let out = "";
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(out);
  } catch {
    return null;
  }
}
