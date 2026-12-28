"use client";

// R-139 (attack plan Ductus#2111 c.8052793124): before any text comes in from outside, everything written so far is
// on the server and its revision is named "Prije uvoza". If either cannot be done, nothing is imported.
import { useLocalIsolatedEditIfAny, useLocalUnconfirmed } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { postTimeMachineCheckpoint, type CheckpointResult } from "../../../../../../src/client/time-machine.ts";

import { importPointHr as t } from "./import-point.messages.hr";

/** null: the import may go on; otherwise the reason it did not start, for the open dialog. */
export type ImportPoint = (current: () => boolean) => Promise<string | null>;
type Deps = {
  unconfirmed: () => boolean;
  edits?: () => number;
  current?: () => boolean;
  revision: () => Promise<number | null>;
  save: (documentId: string, name: string, expectedRevision: number) => Promise<CheckpointResult>;
  /** How long unsent changes may take to be confirmed before the import gives up. */
  waitMs?: number;
};

const STEP_MS = 100;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

export async function pointBeforeImport(documentId: string, { unconfirmed, edits, current, revision, save, waitMs = 15_000 }: Deps): Promise<string | null> {
  if (offline()) return t.offline;
  for (let waited = 0; unconfirmed(); waited += STEP_MS) {
    if (current?.() === false || offline() || waited >= waitMs) return t.unsent;
    await new Promise((resolve) => setTimeout(resolve, STEP_MS));
  }
  if (current?.() === false || offline()) return t.unavailable;
  const before = edits?.();
  const expected = await revision();
  if (current?.() === false || offline() || expected === null || !Number.isSafeInteger(expected) || expected < 0) return t.unavailable;
  if (unconfirmed() || before !== edits?.()) return t.changed;
  // Zero has no saved revision to name. An unconditional request could name another tab's first save.
  if (expected === 0) return null;
  const point = await save(documentId, t.name, expected);
  if (point.kind === "signedOut") return t.signedOut;
  // A new edit can reach the server before the earlier checkpoint response comes back.
  if (unconfirmed() || before !== edits?.()) return t.changed;
  if (offline()) return t.offline;
  if (point.kind === "saved" || point.kind === "alreadySaved") return point.revision === expected ? null : t.changed;
  if (point.kind === "noSavedRevision") return t.changed;
  return t.unavailable;
}

export function useImportPoint(documentId: string, api?: Parameters<typeof postTimeMachineCheckpoint>[2]): ImportPoint {
  const { now, edits } = useLocalUnconfirmed();
  const isolated = useLocalIsolatedEditIfAny();
  return async (current) => {
    // Let synchronous duplicate presses or cancellation invalidate the old request before any write.
    await Promise.resolve();
    return pointBeforeImport(documentId, {
      unconfirmed: now, edits, current,
      async revision() {
        // Read a verified local boundary matching this editor, not the latest remote version.
        if (!isolated) return null;
        // current() may require an editable editor. Check it either side of this read-only hold.
        const read = await isolated.run(async () => undefined);
        return read.kind === "unchanged" ? read.before.revision : null;
      },
      save: (id, name, expected) => postTimeMachineCheckpoint(id, name, api, expected),
    });
  };
}
