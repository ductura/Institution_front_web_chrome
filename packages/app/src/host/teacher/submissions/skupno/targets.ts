import { SKUPNO_MAX } from "./contract";
import type { Plan } from "./model";

/** The one call of the generated client this needs; the bulk actions' wider call fits too. */
type TargetsCall = (
  id: "teacher.assignment-submission-ids.post",
  input: { params: { assignmentId: string }; query: undefined; body: { documentIds: string[] } },
) => Promise<{ ok: true; status: number; body: unknown } | { ok: false; status: number; code: string }>;

type Target = { documentId: string; submissionId: string | null; revision: number | null };
export type TargetMap = ReadonlyMap<string, Target>;

// The contract client validates the shape. Also verify the requested order and both parts of each identity.
export async function readTargets(call: TargetsCall, assignmentId: string, ids: string[], active: () => boolean,
  onExpired: () => void): Promise<TargetMap | null> {
  const targets = new Map<string, Target>();
  try {
    for (let start = 0; start < ids.length; start += SKUPNO_MAX) {
      if (!active()) return null;
      const documentIds = ids.slice(start, start + SKUPNO_MAX);
      const result = await call("teacher.assignment-submission-ids.post", { params: { assignmentId }, query: undefined, body: { documentIds } });
      if (!active()) return null;
      if (result.status === 401) onExpired();
      if (!result.ok || result.status !== 200) return null;
      const { items } = result.body as { items: Target[] };
      if (!Array.isArray(items) || items.length !== documentIds.length) return null;
      for (const [i, row] of items.entries()) {
        if (row.documentId !== documentIds[i] || targets.has(row.documentId)) return null;
        if (row.revision === null ? row.submissionId !== null :
          !Number.isSafeInteger(row.revision) || row.revision < 1 || typeof row.submissionId !== "string" ||
          !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(row.submissionId)) return null;
        targets.set(row.documentId, row);
      }
    }
    return targets;
  } catch { return null; }
}

// The preview is alphabetical. The document and receipt lists must follow this exact order, including skipped rows.
export function targetsFor(plan: Plan, targets: TargetMap | null): (string | null)[] | null {
  const result: (string | null)[] = [];
  for (const { id, subject } of plan.sent) {
    const row = targets?.get(id);
    if (!row || row.revision !== subject.submissionRevision) return null;
    result.push(row.submissionId);
  }
  return result;
}
