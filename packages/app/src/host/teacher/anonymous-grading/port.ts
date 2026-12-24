// ANON-OCJENJIVANJE-LOGIKA: anonymous grading of one assignment through the contract only
// (teacher.anonymous-grading-second.get, .put and .reveal.post). A refusal is never an empty answer, and a write whose
// answer was lost is "unknown", never "done". Who may write is the server's decision: a seminar group teacher
// reads the state, and their write is "notFound" (C-23).
import { createApi } from "../../../../../../src/client/api";

export type GradingCall = ReturnType<typeof createApi>;

export type GradingState = {
  /** off: names are shown; hidden: names are left out; revealed: shown again, for good. */
  readonly state: "off" | "hidden" | "revealed";
  readonly changedAt: string | null;
  readonly changedByName: string | null;
  /** Submitted works without a published grade; the reveal waits for zero. */
  readonly ungradedCount: number;
  /** At least one student has a work; until the names are hidden the teacher could open it by name. */
  readonly worksStarted: boolean;
};

type Refusal = { readonly kind: "notFound" } | { readonly kind: "signedOut" };
export type GradingRead = ({ readonly kind: "ready" } & GradingState) | Refusal | { readonly kind: "unavailable" };
export type GradingWrite =
  /** changed false: the assignment already was as asked. */
  | { readonly kind: "done"; readonly changed: boolean }
  | Refusal
  /** The state does not allow it: a work is already submitted, not every grade is published, teams or peer review. */
  | { readonly kind: "conflict" }
  /** 503, a timeout, a broken connection: the change may have been recorded. */
  | { readonly kind: "unknown" };

export type AnonymousGradingPort = {
  read(assignmentId: string): Promise<GradingRead>;
  set(assignmentId: string, enabled: boolean): Promise<GradingWrite>;
  reveal(assignmentId: string): Promise<GradingWrite>;
};

const none = { query: undefined, body: undefined } as const;

function write(answer: { ok: true; body: { changed: boolean } } | { ok: false; status: number } | null): GradingWrite {
  if (answer === null) return { kind: "unknown" };
  if (answer.ok) return { kind: "done", changed: answer.body.changed };
  if (answer.status === 401) return { kind: "signedOut" };
  if (answer.status === 404) return { kind: "notFound" };
  return answer.status === 409 ? { kind: "conflict" } : { kind: "unknown" };
}

export function anonymousGradingPort(client: () => GradingCall = () => createApi()): AnonymousGradingPort {
  return {
    async read(assignmentId) {
      const r = await client()("teacher.anonymous-grading-second.get", { params: { assignmentId }, query: {}, body: undefined }).catch(() => null);
      if (r === null) return { kind: "unavailable" };
      if (r.ok) return { kind: "ready", ...r.body };
      if (r.status === 401) return { kind: "signedOut" };
      return r.status === 404 ? { kind: "notFound" } : { kind: "unavailable" };
    },
    async set(assignmentId, enabled) {
      return write(await client()("teacher.anonymous-grading.put", { params: { assignmentId }, query: undefined, body: { enabled } }).catch(() => null));
    },
    async reveal(assignmentId) {
      return write(await client()("teacher.anonymous-grading.reveal.post", { params: { assignmentId }, ...none }).catch(() => null));
    },
  };
}
