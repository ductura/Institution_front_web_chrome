"use client";

// R-139 (attack plan Ductus#2111 c.8052793124): before any text comes in from outside, everything written so far is
// on the server and its revision is named "Prije uvoza". If either cannot be done, nothing is imported.
import { useLocalUnconfirmed } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { postTimeMachineCheckpoint, type CheckpointResult } from "../../../../../../src/client/time-machine.ts";

import { importPointHr as t } from "./import-point.messages.hr";

/** null: the import may go on; otherwise the reason it did not start, for the open dialog. */
export type ImportPoint = (current: () => boolean) => Promise<string | null>;
type Deps = {
  unconfirmed: () => boolean;
  edits?: () => number;
  current?: () => boolean;
  save: (documentId: string, name: string) => Promise<CheckpointResult>;
  /** How long unsent changes may take to be confirmed before the import gives up. */
  waitMs?: number;
};

const STEP_MS = 100;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

export async function pointBeforeImport(documentId: string, { unconfirmed, edits, current, save, waitMs = 15_000 }: Deps): Promise<string | null> {
  if (offline()) return t.offline;
  for (let waited = 0; unconfirmed(); waited += STEP_MS) {
    if (current?.() === false || offline() || waited >= waitMs) return t.unsent;
    await new Promise((resolve) => setTimeout(resolve, STEP_MS));
  }
  if (current?.() === false || offline()) return t.unavailable;
  const before = edits?.();
  const point = await save(documentId, t.name);
  if (point.kind === "signedOut") return t.signedOut;
  // A new edit can reach the server before the earlier checkpoint response comes back.
  if (unconfirmed() || before !== edits?.()) return t.changed;
  if (offline()) return t.offline;
  // An empty work has no revision yet, so there is no earlier state to keep. A revision keeps its first name.
  if (point.kind === "saved" || point.kind === "alreadySaved" || point.kind === "noSavedRevision") return null;
  return t.unavailable;
}

export function useImportPoint(documentId: string, api?: Parameters<typeof postTimeMachineCheckpoint>[2]): ImportPoint {
  const { now, edits } = useLocalUnconfirmed();
  return async (current) => {
    // Let synchronous duplicate presses or cancellation invalidate the old request before any write.
    await Promise.resolve();
    return pointBeforeImport(documentId, { unconfirmed: now, edits, current, save: (id, name) => postTimeMachineCheckpoint(id, name, api) });
  };
}
