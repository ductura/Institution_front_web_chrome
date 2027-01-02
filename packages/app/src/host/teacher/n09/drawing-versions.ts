// R-11: the versions of the drawings kept beside a work, each at its place in the record. The server tells only the last
// segment it had received before a version, so a version stands after the last change of that segment and no time is shown.
import { useEffect, useMemo, useState } from "react";

import { createApi, type ApiResult } from "@/client/api";
import { replayStepReferences, type ReplayPlayer } from "@/client/replay-record/replay-player";

type Player = Extract<ReplayPlayer, { ok: true }>;
export type DrawingVersion = Extract<ApiResult<"work.replay-drawing-versions.get">, { ok: true }>["body"]["drawingVersions"][number];
/** `after` is the shown change a version stands behind, 0 before the first one, null when the read record does not hold its place. */
export type PlacedVersion = DrawingVersion & { readonly after: number | null };
export type DrawingsRead = { readonly kind: "ready"; readonly versions: readonly DrawingVersion[] } | { readonly kind: "failed" };

/** `player` is the original one, as only it knows the segments; `shownOf` turns its steps into the shown changes. */
export function placeVersions(versions: readonly DrawingVersion[], player: Player, shownOf: (index: number) => number): PlacedVersion[] {
  const references = versions.some((v) => v.afterSegmentHash !== null) ? replayStepReferences(player) : null;
  const last = new Map<string, number>();
  for (let index = 1; references !== null && index <= player.total; index += 1) {
    const reference = references.at(index);
    if (reference !== null) last.set(reference.segmentHash, index);
  }
  return versions.map((version) => {
    if (version.afterSegmentHash === null) return { ...version, after: 0 };
    const index = last.get(version.afterSegmentHash);
    return { ...version, after: index === undefined ? null : shownOf(index) };
  });
}

/** The newest version of each drawing at change `n`, in the order the drawings came. */
export function versionsAt(versions: readonly PlacedVersion[], n: number): PlacedVersion[] {
  const newest = new Map<string, PlacedVersion>();
  for (const version of versions) {
    if (version.after === null || version.after > n) continue;
    const known = newest.get(version.drawingId);
    if (known === undefined || known.version < version.version) newest.set(version.drawingId, version);
  }
  return [...newest.values()];
}

/** Null while reading, and for a work the reader has no such list of (404): then the replay says nothing about drawings. */
export function useDrawingVersions(documentId: string | undefined, current: (() => boolean) | undefined): { read: DrawingsRead | null; retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const request = useMemo(() => ({ documentId, current, attempt }), [documentId, current, attempt]);
  const [answer, setAnswer] = useState<{ request: typeof request; read: DrawingsRead | null } | null>(null);
  useEffect(() => {
    const { documentId: id, current: open } = request;
    if (id === undefined || open === undefined || !open()) return;
    let active = true;
    const finish = (read: DrawingsRead | null) => { if (active && open()) setAnswer({ request, read }); };
    // A StrictMode cleanup before the first microtask must not issue a second read.
    void Promise.resolve().then(async () => {
      if (!active || !open()) return;
      const got = await createApi()("work.replay-drawing-versions.get", { params: { documentId: id }, query: undefined, body: undefined });
      if (got.ok) finish({ kind: "ready", versions: got.body.drawingVersions });
      else finish(got.status === 404 || got.status === 401 ? null : { kind: "failed" });
    }).catch(() => finish({ kind: "failed" }));
    return () => { active = false; };
  }, [request]);
  return { read: answer?.request === request ? answer.read : null, retry: () => setAttempt((value) => value + 1) };
}
