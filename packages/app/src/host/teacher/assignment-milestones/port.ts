// The routes the teacher's milestones on one assignment use, through the shared client (no direct network calls).
import type { createApi } from "@/client/api";

import { writeOutcome } from "../../shared/actions/write-outcome";
import type { Milestone } from "./model";

export type Call = ReturnType<typeof createApi>;

export type MilestonesRead =
  | { readonly kind: "ready"; readonly milestones: readonly Milestone[] }
  /** Not a course assignment (a mentoring one has its own plan) or not one the teacher sees: no section. */
  | { readonly kind: "none" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

export type MilestonesWrite =
  | { readonly kind: "saved"; readonly milestones: readonly Milestone[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "gone" }
  /** A stage was already submitted, so it cannot be removed. */
  | { readonly kind: "conflict" }
  | { readonly kind: "invalid"; readonly code: string }
  /** No sure answer: the change may be on the server. */
  | { readonly kind: "unconfirmed" }
  | { readonly kind: "failed" };

type Wire = { readonly id: string; readonly title: string; readonly description: string; readonly dueAt: string };
const plain = (list: readonly Wire[]): Milestone[] => list.map((m) => ({ id: m.id, title: m.title, description: m.description, dueAt: m.dueAt }));

export async function readMilestones(call: Call, assignmentId: string): Promise<MilestonesRead> {
  try {
    const r = await call("teacher.assignment-milestones.get", { params: { assignmentId }, query: undefined, body: undefined });
    if (r.ok) return { kind: "ready", milestones: plain(r.body.milestones) };
    return r.status === 401 ? { kind: "signedOut" } : r.status === 404 ? { kind: "none" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** teacher.assignment-milestones.put with the whole list; saved only when the answer is a list. */
export async function writeMilestones(
  call: Call, assignmentId: string, milestones: readonly { id?: string; title: string; description: string; dueAt: string }[],
): Promise<MilestonesWrite> {
  try {
    const r = await call("teacher.assignment-milestones.put", {
      params: { assignmentId }, query: undefined, body: { milestones: milestones.map((m) => ({ ...m })) },
    });
    if (r.ok) return { kind: "saved", milestones: plain(r.body.milestones) };
    if (writeOutcome(r).kind === "unconfirmed") return { kind: "unconfirmed" };
    const s = r.status;
    return s === 401 ? { kind: "signedOut" } : s === 404 ? { kind: "gone" } : s === 409 ? { kind: "conflict" }
      : s === 422 ? { kind: "invalid", code: String(r.code) } : { kind: "failed" };
  } catch {
    return { kind: "unconfirmed" };
  }
}
