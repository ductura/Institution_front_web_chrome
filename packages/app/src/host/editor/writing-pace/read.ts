// WEB-TEMPO-PISANJA: the one read of the pace, through the contract only (student.assignment-writing-pace.get).
// A refusal is never an empty answer: signed out, forbidden, not found and unavailable are states of their own.
import type { createApi } from "@/client/api";

type Api = ReturnType<typeof createApi>;
type Answer = Extract<Awaited<ReturnType<Api>>, { ok: true }>;
export type PaceBody = Extract<Answer, { body: { pace: unknown } }>["body"];

export type PaceRead =
  | { readonly kind: "ok"; readonly body: PaceBody }
  | { readonly kind: "notFound" }
  | { readonly kind: "forbidden" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

const SIGNED_OUT: ReadonlySet<string> = new Set(["unauthorized", "session_expired"]);

export async function readPace(call: Api, assignmentId: string): Promise<PaceRead> {
  let r;
  try {
    r = await call("student.assignment-writing-pace.get", { params: { assignmentId }, query: undefined, body: undefined });
  } catch {
    return { kind: "unavailable" };
  }
  if (r.ok) return { kind: "ok", body: r.body };
  if (SIGNED_OUT.has(r.code)) return { kind: "signedOut" };
  if (r.status === 403 || r.code === "forbidden") return { kind: "forbidden" };
  return r.status === 404 || r.code === "not_found" ? { kind: "notFound" } : { kind: "unavailable" };
}
