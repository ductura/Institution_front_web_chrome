// STE-NOV-3: every whole-work return of one assignment, from notifications.returned-for-revision.list.get, all pages
// (newest first, `before` the last id), filtered by the assignment (`targetId`). The revision contract next door
// reads only the first page for the newest return; the history needs them all. A read that fails is "unavailable",
// never a shorter history.
import migrationContracts from "../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../src/client/schema-check";
import type { RevisionCall } from "../submission/revision/contract";

/** One return: the teacher's comment on the whole work, when it was sent and by when the revision is due. */
export type ReturnItem = { readonly id: string; readonly documentId: string; readonly comment: string; readonly dueAt: string | null; readonly at: string };

export type ReturnsRead = { readonly kind: "ready"; readonly returns: readonly ReturnItem[] } | { readonly kind: "signedOut" } | { readonly kind: "unavailable" };

const PAGE = migrationContracts["notifications.returned-for-revision.list.get"].responses["200"].content["application/json"].schema as Schema;
/** 20 pages of 50: far beyond any assignment's rounds; a list that does not end by then is not shown short. */
const MAX_PAGES = 20;

type Raw = { id: string; targetId: string; documentId: string; comment: string; revisionDueAt: string | null; createdAt: string };

export async function readReturns(call: RevisionCall, assignmentId: string): Promise<ReturnsRead> {
  const target = assignmentId.toLowerCase();
  const mine: ReturnItem[] = [];
  let before: string | null = null;
  try {
    for (let page = 0; page < MAX_PAGES; page++) {
      const r = await call("notifications.returned-for-revision.list.get", { params: undefined, query: before === null ? undefined : { before }, body: undefined });
      if (!r.ok) return r.status === 401 ? { kind: "signedOut" } : { kind: "unavailable" };
      if (r.status !== 200 || !matchesSchema(PAGE, r.body)) return { kind: "unavailable" };
      const body = r.body as { notifications: Raw[]; nextBefore: string | null };
      for (const n of body.notifications) {
        if (n.targetId.toLowerCase() === target) mine.push({ id: n.id, documentId: n.documentId, comment: n.comment, dueAt: n.revisionDueAt, at: n.createdAt });
      }
      if (body.nextBefore === null) return new Set(mine.map((m) => m.id)).size === mine.length ? { kind: "ready", returns: mine } : { kind: "unavailable" };
      before = body.nextBefore;
    }
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}
