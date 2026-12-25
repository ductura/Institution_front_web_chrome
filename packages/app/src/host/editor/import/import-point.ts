"use client";

// R-139 (attack plan Ductus#2111 c.8052793124): before any text comes in from outside, everything written so far is
// on the server and its revision is named "Prije uvoza". If either cannot be done, nothing is imported.
import { useLocalUnconfirmed } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { postTimeMachineCheckpoint, type CheckpointResult } from "../../../../../../src/client/time-machine.ts";

import { importPointHr as t } from "./import-point.messages.hr";

/** null: the import may go on; otherwise the reason it did not start, for the open dialog. */
export type ImportPoint = () => Promise<string | null>;
type Deps = {
  unconfirmed: () => boolean;
  save: (documentId: string, name: string) => Promise<CheckpointResult>;
  /** How long unsent changes may take to be confirmed before the import gives up. */
  waitMs?: number;
};

const STEP_MS = 100;
const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;

export async function pointBeforeImport(documentId: string, { unconfirmed, save, waitMs = 15_000 }: Deps): Promise<string | null> {
  if (offline()) return t.offline;
  for (let waited = 0; unconfirmed(); waited += STEP_MS) {
    if (offline() || waited >= waitMs) return t.unsent;
    await new Promise((resolve) => setTimeout(resolve, STEP_MS));
  }
  const point = await save(documentId, t.name);
  // An empty work has no revision yet, so there is no earlier state to keep. A revision keeps its first name.
  if (point.kind === "saved" || point.kind === "alreadySaved" || point.kind === "noSavedRevision") return null;
  return point.kind === "signedOut" ? t.signedOut : t.unavailable;
}

export function useImportPoint(documentId: string, api?: Parameters<typeof postTimeMachineCheckpoint>[2]): ImportPoint {
  const { now } = useLocalUnconfirmed();
  return () => pointBeforeImport(documentId, { unconfirmed: now, save: (id, name) => postTimeMachineCheckpoint(id, name, api) });
}
