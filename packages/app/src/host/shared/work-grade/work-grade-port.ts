// NF-N-OCJENA-WEB: the routes of the working grade, through the shared client only (no direct network calls).
import type { createApi } from "@/client/api";

import { sendWithKey } from "../actions/request-key";
import type { GradeEntry, PutBody } from "./work-grade-model";

export type Call = ReturnType<typeof createApi>;
export type GradeRead =
  | { kind: "ready"; current: GradeEntry | null; shown: GradeEntry | null; history: readonly GradeEntry[] }
  | { kind: "signedOut" } | { kind: "notFound" } | { kind: "unavailable" };
export type GradeSave =
  | { kind: "saved"; current: GradeEntry | null; shown: GradeEntry | null; history: readonly GradeEntry[] }
  | { kind: "signedOut" } | { kind: "gone" } | { kind: "conflict" } | { kind: "invalid" } | { kind: "failed" } | { kind: "unconfirmed" }
  /** 403, with the reason the server gave: a change of a published grade may ask for a fresh code (IDN-6). */
  | { kind: "denied"; reason?: string };

const entry = (e: {
  id: string; grade: GradeEntry["grade"]; previousGrade: GradeEntry["grade"] | null; reason: string | null; published: boolean; recordedAt: string;
  points?: GradeEntry["points"]; previousPoints?: GradeEntry["previousPoints"];
}): GradeEntry => ({
  id: e.id, grade: e.grade, previousGrade: e.previousGrade, reason: e.reason, published: e.published, recordedAt: e.recordedAt,
  points: e.points ?? null, previousPoints: e.previousPoints ?? null,
});

export async function readWorkGrade(call: Call, documentId: string): Promise<GradeRead> {
  try {
    const r = await call("teacher.work-grade.get", { params: { documentId }, query: undefined, body: undefined });
    if (r.ok) return { kind: "ready", current: r.body.current && entry(r.body.current), shown: r.body.shown && entry(r.body.shown), history: r.body.history.map(entry) };
    return r.status === 401 ? { kind: "signedOut" } : r.status === 404 ? { kind: "notFound" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * The state changes only after the server confirmed (B-6): "saved" carries the server's answer.
 * `unconfirmed`: a lost answer or a 5xx, after which the grade may be saved; the same grade sent again keeps its key, so it is entered once. Every other kind but `saved` wrote nothing.
 */
export async function saveWorkGrade(call: Call, documentId: string, body: PutBody): Promise<GradeSave> {
  const sent = await sendWithKey(`teacher.work-grade.put:${documentId}`, body, (requestKey) =>
    call("teacher.work-grade.put", { params: { documentId }, query: undefined, body: { ...body, requestKey } }));
  if (sent.kind === "unconfirmed") return sent;
  if (sent.kind === "refused") {
    if (sent.status === 401) return { kind: "signedOut" };
    if (sent.status === 403) return { kind: "denied", ...(sent.reason === undefined ? {} : { reason: sent.reason }) };
    if (sent.status === 404) return { kind: "gone" };
    if (sent.status === 409) return { kind: "conflict" };
    return sent.status === 422 ? { kind: "invalid" } : { kind: "failed" };
  }
  try {
    const { current, shown, history } = sent.result.body;
    return { kind: "saved", current: current && entry(current), shown: shown && entry(shown), history: history.map(entry) };
  } catch {
    return { kind: "unconfirmed" };
  }
}
