"use client";

// PIL-D7-OBNOVA: restoring a version in the "Povijest rada" window. The state lives beside the window, not in it:
// a restore that still waits for its receipt goes on, and says so, after the window is closed and opened again.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import type { Version } from "../../time-machine/model";
import { restoreMessages as text } from "./messages.hr";
import {
  awaitRestoreReceipt, confirmRestored, recordRestored, refuseRestored, restoreVersion, type RestoredLabel, type RestoreOutcome, type RestorePort,
} from "./model";

const onLine = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => { window.removeEventListener("online", change); window.removeEventListener("offline", change); };
};
/** Without a network the restore cannot reach the server, so it waits for it (NF2-P15). */
const useOnline = () => useSyncExternalStore(onLine, () => navigator.onLine !== false, () => true);

export type Restoring = {
  readonly online: boolean;
  readonly busy: boolean;
  /** Why the last restore of `from` made no new version; null after one that did, or once dismissed. */
  readonly refusal: { readonly from: number; readonly kind: Exclude<RestoreOutcome["kind"], "saved" | "pending"> } | null;
  /** This page's restores, so each new revision carries "vraćeno iz verzije N". */
  readonly restored: readonly RestoredLabel[];
  /** What a screen reader is told about the last of them. */
  readonly announced: string | null;
  /** Grows whenever the list of versions is older than the server's. */
  readonly round: number;
  /** True once the text of `from` is in the sheet, confirmed or not. */
  readonly run: (versions: readonly Version[], from: number) => Promise<boolean>;
  readonly dismiss: () => void;
};

export function useRestore(documentId: string, port: RestorePort): Restoring {
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  // `busy` is the last render's: a second click before the next render still sees false. The ref holds the restore
  // from its first click, so a second one never reaches the port, whose refusal would clear `busy` while the first still runs.
  const running = useRef(false);
  const [refusal, setRefusal] = useState<Restoring["refusal"]>(null);
  // Outside the list on purpose: a read of the list that fails hides the list, never the labels (INT-21).
  const [restored, setRestored] = useState<readonly RestoredLabel[]>([]);
  const next = useRef(0);
  const [announced, setAnnounced] = useState<string | null>(null);
  const [round, setRound] = useState(0);
  const mounted = useRef(true);
  const lifetime = useRef({});

  useEffect(() => {
    lifetime.current = {};
    mounted.current = true;
    setRestored([]);
    setAnnounced(null);
    setRefusal(null);
    return () => { mounted.current = false; };
  }, [documentId, port]);

  const record = (from: number, outcome: Extract<RestoreOutcome, { kind: "saved" | "pending" }>) => {
    const at = next.current++;
    const confirmed = outcome.kind === "saved";
    setRestored((labels) => recordRestored(labels, at, from, confirmed));
    setAnnounced(confirmed ? text.done(from) : text.pending);
    if (outcome.kind === "saved") return;
    const { receipt } = outcome;
    const operationLifetime = lifetime.current;
    const active = () => mounted.current && lifetime.current === operationLifetime;
    // Pending: the label turns confirmed when the server's receipt comes, and the list is read again.
    // No upper bound on purpose: each operation's receipt waits on its own, and the text
    // stays in the sheet and the journal, so the page keeps asking while it is open.
    // Only a label the server refused for good ends the wait; it then stays unconfirmed and says so.
    void awaitRestoreReceipt(receipt === undefined ? port : { ...port, receipt }, active).then((answer) => {
      if (answer === "stopped" || !active()) return;
      if (answer === "refused") {
        setRestored((labels) => refuseRestored(labels, at));
        setAnnounced(text.refused);
        return;
      }
      setRestored((labels) => confirmRestored(labels, at));
      setAnnounced(text.confirmedLater(from));
      setRound((n) => n + 1);
    });
  };

  const run = async (versions: readonly Version[], from: number): Promise<boolean> => {
    if (running.current || !online) return false;
    running.current = true;
    const operationLifetime = lifetime.current;
    setBusy(true);
    setRefusal(null);
    const outcome = await restoreVersion(port, documentId, versions, from);
    running.current = false;
    setBusy(false);
    if (lifetime.current !== operationLifetime) return false;
    if (outcome.kind === "saved" || outcome.kind === "pending") {
      record(from, outcome);
      if (outcome.kind === "saved") setRound((n) => n + 1);
      return true;
    }
    setRefusal({ from, kind: outcome.kind });
    // The list is older than the server's head: it is read again, so the next try starts from the new one.
    if (outcome.kind === "stale") setRound((n) => n + 1);
    return false;
  };

  return { online, busy, refusal, restored, announced, round, run, dismiss: () => setRefusal(null) };
}
