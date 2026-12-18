// Pure rules of "restore an earlier version of my own text" (WEB-1907; plan P-D7). Restoring is a
// NEW signed revision written through the save path the editor already uses (the port wraps it);
// no earlier revision is ever removed or changed, so the replay (wave 9) stays exact and shows the
// restore as its own step. No network call is made here; the port is built on src/client.
import type { Version } from "../../time-machine/model";

export type RestoreOutcome =
  /**
   * The server confirmed the restored text with a verified receipt and recorded its restore label. No revision number: the receipt
   * stays inside the save path, and the version list is no proof of which checkpoint it made.
   */
  | { readonly kind: "saved" }
  | { readonly kind: "stale"; readonly currentRevision: number }
  /** The text is in the sheet; its exact revision or its persistent restore label still awaits confirmation. */
  | { readonly kind: "pending"; readonly receipt?: () => Promise<"confirmed" | "signedOut" | "waiting" | "refused"> }
  | { readonly kind: "signedOut" | "unavailable" | "unchanged" };

export interface RestorePort {
  /** Saves the text of `fromRevision` as a new revision on top of `baseRevision` (the save path). */
  restore(documentId: string, fromRevision: number, baseRevision: number): Promise<RestoreOutcome>;
  /**
   * Legacy/test ports may expose their pending receipt here. The real port returns one on each pending
   * outcome so two restores never share another operation's confirmation.
   */
  receipt?(): Promise<"confirmed" | "signedOut" | "waiting" | "refused">;
}

/**
 * A restore made on this page: "vraćeno iz verzije N", confirmed, still waiting for the receipt, or `refused`: the
 * server answered it will never take this label (the text itself is saved), so nothing is waited for any more.
 */
export type RestoredLabel = { readonly at: number; readonly from: number; readonly confirmed: boolean; readonly refused?: true };

/** Adds the label of one restore; `at` keeps it apart from another restore of the same version. */
export function recordRestored(labels: readonly RestoredLabel[], at: number, from: number, confirmed: boolean): readonly RestoredLabel[] {
  return [...labels, { at, from, confirmed }];
}

/** The receipt came: only that restore's label turns confirmed, every other label stays as it was. */
export function confirmRestored(labels: readonly RestoredLabel[], at: number): readonly RestoredLabel[] {
  return labels.map((label) => (label.at === at ? { ...label, confirmed: true } : label));
}

/** The server will never take this restore's label: only that label stops waiting, unconfirmed. */
export function refuseRestored(labels: readonly RestoredLabel[], at: number): readonly RestoredLabel[] {
  return labels.map((label) => (label.at === at && !label.confirmed ? { ...label, refused: true as const } : label));
}

/**
 * Follows a pending restore until its receipt and annotation are confirmed (INT-21). "confirmed" only on "confirmed";
 * "refused" when the server will never take the label; a sign-out, a port without `receipt`, a receipt that
 * throws, or `active` turning false (the page went away) is "stopped", and the label stays "čeka potvrdu".
 * "waiting" asks again: each ask waits on its own.
 */
export async function awaitRestoreReceipt(port: RestorePort, active: () => boolean): Promise<"confirmed" | "refused" | "stopped"> {
  if (port.receipt === undefined) return "stopped";
  while (active()) {
    let answer: "confirmed" | "signedOut" | "waiting" | "refused";
    try {
      answer = await port.receipt();
    } catch {
      return "stopped";
    }
    if (!active() || answer === "signedOut") return "stopped";
    // A refused label stays unconfirmed for good: stop asking.
    if (answer === "refused" || answer === "confirmed") return answer;
  }
  return "stopped";
}

export type RestoreRecord = { readonly fromRevision: number; readonly newRevision: number; readonly minute: string };

/** The newest revision of the list, or 0 when there is none. */
export function headRevision(versions: readonly Version[]): number {
  return versions.reduce((max, v) => Math.max(max, v.revision), 0);
}

/** Only earlier revisions can be restored, newest first; the head is already the current text. */
export function restorableVersions(versions: readonly Version[]): readonly Version[] {
  const head = headRevision(versions);
  const byRevision = new Map(versions.filter((v) => v.revision < head).map((v) => [v.revision, v]));
  return [...byRevision.values()].sort((a, b) => b.revision - a.revision);
}

/** Restores through the port; a port that throws is unavailable, never a guessed result. */
export async function restoreVersion(
  port: RestorePort, documentId: string, versions: readonly Version[], fromRevision: number,
): Promise<RestoreOutcome> {
  if (!restorableVersions(versions).some((v) => v.revision === fromRevision)) return { kind: "unavailable" };
  const base = headRevision(versions);
  try {
    return await port.restore(documentId, fromRevision, base);
  } catch {
    return { kind: "unavailable" };
  }
}

/** History after a restore: every earlier version stays, the restore is one new checkpoint on top. */
export function versionsAfterRestore(versions: readonly Version[], record: RestoreRecord): readonly Version[] {
  if (record.newRevision <= headRevision(versions)) return versions;
  return [...versions, { kind: "checkpoint", revision: record.newRevision, savedMinute: record.minute }];
}

/** The slice of a replay change this module needs (src/client/replay-record ReplayChange). */
export type ReplayChangeLike = { readonly index: number; readonly kind: string };

export type ReplayItem =
  | { readonly type: "change"; readonly change: ReplayChangeLike }
  | { readonly type: "restore"; readonly index: number; readonly fromRevision: number };

/**
 * The replay shows a restore as its own step: the change at `restoreAtIndex` is the segment that
 * carried the restore, so it becomes one "restore" item instead of an ordinary edit. All other
 * changes are kept, in order, and nothing is dropped.
 */
export function replayItems(
  changes: readonly ReplayChangeLike[], restoreAtIndex: Readonly<Record<number, number>>,
): readonly ReplayItem[] {
  return changes.map((change): ReplayItem => {
    const from = restoreAtIndex[change.index];
    return from === undefined ? { type: "change", change } : { type: "restore", index: change.index, fromRevision: from };
  });
}
