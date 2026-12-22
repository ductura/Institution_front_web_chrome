import type { ArchiveWork } from "../../../../../../src/client/student-archive.ts";
import type { DeletionRequest, TrashedDraft } from "../../../../../../src/client/work-deletion.ts";

export type DraftRow = { readonly documentId: string; readonly work: ArchiveWork };
/** `work` is null for a work outside an assignment, which the archive does not list. */
export type TrashRow = { readonly documentId: string; readonly work: ArchiveWork | null; readonly purgeAfter: string; readonly restorable: boolean };
/** `request` is the newest one; a rejected request leaves room for a new one. */
export type SubmittedRow = { readonly documentId: string; readonly work: ArchiveWork | null; readonly request: DeletionRequest | null; readonly canAsk: boolean };
export type DeletionView = { readonly drafts: readonly DraftRow[]; readonly trash: readonly TrashRow[]; readonly submitted: readonly SubmittedRow[] };

/**
 * One view from the three reads; the archive gives the names, joined by the document id. A work with any submission,
 * also a withdrawn one, counts as submitted: the server refuses to put it in the trash. An empty answer of one read
 * never hides a row of another, so a trashed draft or a request without a name still shows.
 */
export function deletionView(works: readonly ArchiveWork[], trashed: readonly TrashedDraft[], requests: readonly DeletionRequest[], now: Date): DeletionView {
  const byId = new Map(works.map((w) => [w.workId, w]));
  const isSubmitted = (id: string) => (byId.get(id)?.submissions.length ?? 0) > 0;
  const newest = new Map<string, DeletionRequest>();
  for (const r of requests) {
    const held = newest.get(r.documentId);
    if (held === undefined || r.createdAt > held.createdAt) newest.set(r.documentId, r);
  }
  const trash = trashed.filter((d) => !isSubmitted(d.documentId)).map((d) => ({
    documentId: d.documentId, work: byId.get(d.documentId) ?? null, purgeAfter: d.purgeAfter,
    restorable: Date.parse(d.purgeAfter) > now.getTime(),
  }));
  const inTrash = new Set(trash.map((d) => d.documentId));
  const row = (documentId: string): SubmittedRow => {
    const request = newest.get(documentId) ?? null;
    return { documentId, work: byId.get(documentId) ?? null, request, canAsk: request === null || request.state === "rejected" };
  };
  return {
    drafts: works.filter((w) => w.submissions.length === 0 && !inTrash.has(w.workId) && !newest.has(w.workId))
      .map((work) => ({ documentId: work.workId, work })),
    trash,
    submitted: [
      ...works.filter((w) => w.submissions.length > 0 || newest.has(w.workId)).map((w) => row(w.workId)),
      ...[...newest.keys()].filter((id) => !byId.has(id)).map(row),
    ],
  };
}

/** Code points, as the contract counts them. */
export const reasonLength = (reason: string): number => [...reason].length;
