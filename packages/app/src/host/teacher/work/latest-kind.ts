import { createApi } from "@/client/api";
import { askWorkVersions } from "@/client/work-versions";

type Call = ReturnType<typeof createApi>;

export type LatestKind = Awaited<ReturnType<typeof readLatestKind>>;

/**
 * One revision through the owner route (owner and mentor). A course teacher gets 404 there; the teacher route serves
 * them the submitted revisions, and only those.
 */
export async function askVersion(documentId: string, revision: number, call: Call) {
  const params = { documentId, revision: String(revision) };
  const own = await call("work.version.get", { params, query: {}, body: undefined });
  if (own.ok || own.status !== 404) return own;
  return await call("teacher.work.submission-version.get", { params, query: undefined, body: undefined });
}

/** One consistent list and its newest revision for detecting sheets and slides only. */
export async function readLatestKind(documentId: string, call: Call = createApi()) {
  try {
    const list = await askWorkVersions(documentId, call);
    if (!list.ok) return { kind: "failed", status: list.status } as const;
    const { nextBeforeRevision } = list.body;
    let versions = list.body.versions;
    const newest = () => versions.reduce<number | null>((max, v) => max === null || v.revision > max ? v.revision : max, null);
    let latest = newest();
    if (latest === null) return { kind: "empty" } as const;
    if (!Number.isSafeInteger(latest) || latest < 0) return { kind: "invalid" } as const;
    let one: Awaited<ReturnType<typeof askVersion>> = await call("work.version.get", { params: { documentId, revision: String(latest) }, query: {}, body: undefined });
    if (!one.ok && one.status === 404) {
      // A course teacher: only what was submitted is theirs to read, so only that is listed.
      versions = versions.filter((v) => v.kind === "submission");
      latest = newest();
      if (latest === null) return { kind: "failed", status: 404 } as const;
      one = await call("teacher.work.submission-version.get", { params: { documentId, revision: String(latest) }, query: undefined, body: undefined });
    }
    if (!one.ok) return { kind: "failed", status: one.status } as const;
    return { kind: "ready", versions, latest, more: nextBeforeRevision !== null, body: one.body } as const;
  } catch {
    return { kind: "failed", status: 0 } as const;
  }
}
