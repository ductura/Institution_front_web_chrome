import { createApi } from "@/client/api";
import { askWorkVersions } from "@/client/work-versions";

export type LatestKind = Awaited<ReturnType<typeof readLatestKind>>;

/** One consistent list and its newest revision for detecting sheets and slides only. */
export async function readLatestKind(documentId: string, call = createApi()) {
  try {
    const list = await askWorkVersions(call, documentId);
    if (!list.ok) return { kind: "failed", status: list.status } as const;
    const { versions, nextBeforeRevision } = list.body;
    const latest = versions.reduce<number | null>((max, v) => max === null || v.revision > max ? v.revision : max, null);
    if (latest === null) return { kind: "empty" } as const;
    if (!Number.isSafeInteger(latest) || latest < 0) return { kind: "invalid" } as const;
    const one = await call("work.version.get", { params: { documentId, revision: String(latest) }, query: {}, body: undefined });
    if (!one.ok) return { kind: "failed", status: one.status } as const;
    return { kind: "ready", versions, latest, more: nextBeforeRevision !== null, body: one.body } as const;
  } catch {
    return { kind: "failed", status: 0 } as const;
  }
}
