// NF-3 PR-16 (E-7b, PO-40): the teacher's request for revision of this work, from
// notifications.returned-for-revision.list.get of the contract excerpt, checked against the
// contract's answer schema. The notification's `targetId` is the assignment, as the shell's
// notifications read it (`/student/radni-prostor/{targetId}`). Pages are ordered newest first;
// a rejected call reads as "unknown", and the steps then show no revision block at all.
import migrationContracts from "../../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../../src/client/schema-check";

export type RevisionCall = (
  id: "notifications.returned-for-revision.list.get",
  input: { readonly params?: undefined; readonly query?: Readonly<Record<string, string>>; readonly body?: undefined },
) => Promise<{ ok: true; status: number; body: unknown } | { ok: false; status: number; code: string }>;

export type RevisionRequest = {
  readonly id: string;
  /** The work the request is about; `collaboration.revision-send.post` takes it as `documentId`. */
  readonly documentId: string;
  /** The teacher's comment, up to 2000 characters. */
  readonly comment: string;
  /** The deadline of the revision (obligatory by decision 2151; the contract still allows null). */
  readonly dueAt: string | null;
  readonly createdAt: string;
};

export type RevisionRead =
  | { readonly kind: "ready"; readonly request: RevisionRequest | null }
  | { readonly kind: "session-expired" }
  | { readonly kind: "nepoznato" };

const PAGE = migrationContracts["notifications.returned-for-revision.list.get"].responses["200"].content["application/json"].schema as Schema;

type Raw = { id: string; targetId: string; documentId: string; comment: string; revisionDueAt: string | null; createdAt: string };

// A page holds at most 50 notices. Stop at the first matching page for a single
// work. Lists need later pages too, since an older return may still be open.
async function readPages(call: RevisionCall, collect: (rows: Raw[]) => boolean): Promise<"ready" | "session-expired" | "nepoznato"> {
  const seen = new Set<string>();
  let before: string | null = null;
  try {
    do {
      const result = await call("notifications.returned-for-revision.list.get", {
        params: undefined, query: before === null ? undefined : { before }, body: undefined,
      });
      if (!result.ok) return result.status === 401 ? "session-expired" : "nepoznato";
      if (result.status !== 200 || !matchesSchema(PAGE, result.body)) return "nepoznato";
      const page = result.body as { notifications: Raw[]; nextBefore: string | null };
      if (collect(page.notifications)) return "ready";
      before = page.nextBefore;
      if (before !== null) {
        if (seen.has(before.toLowerCase()) || !page.notifications.length) return "nepoznato";
        seen.add(before.toLowerCase());
      }
    } while (before !== null);
    return "ready";
  } catch {
    return "nepoznato";
  }
}

export async function readRevisionRequest(call: RevisionCall, assignmentId: string): Promise<RevisionRead> {
  const key = assignmentId.toLowerCase();
  let request: RevisionRequest | null = null;
  const kind = await readPages(call, rows => {
    for (const n of rows) {
      if (n.targetId.toLowerCase() !== key || (request && request.createdAt >= n.createdAt)) continue;
      request = { id: n.id, documentId: n.documentId, comment: n.comment, dueAt: n.revisionDueAt, createdAt: n.createdAt };
    }
    return request !== null;
  });
  return kind === "ready" ? { kind, request } : { kind };
}

/** Keep only the newest date and deadline for each assignment. Never expose a partial list. */
export async function readReturnsByAssignment(call: RevisionCall): Promise<ReadonlyMap<string, { dueAt: string | null; createdAt: string }> | null> {
  const byAssignment = new Map<string, { dueAt: string | null; createdAt: string }>();
  const kind = await readPages(call, rows => {
    for (const n of rows) {
      const key = n.targetId.toLowerCase();
      const known = byAssignment.get(key);
      if (!known || known.createdAt < n.createdAt) byAssignment.set(key, { dueAt: n.revisionDueAt, createdAt: n.createdAt });
    }
    return false;
  });
  return kind === "ready" ? byAssignment : null;
}
