import { healthMessages as t } from "./messages.hr";

import type { BackupsData } from "./read";

/**
 * The contract (ops.backups.get) does not report the interval between copies, so the warning uses this named
 * assumption: a daily copy plus two hours of slack. Change it here when the server reports its own interval.
 */
export const BACKUP_STALE_AFTER_HOURS = 26;

export type BackupRow = { readonly id: string; readonly label: string; readonly value: string; readonly tone?: "ok" | "bad" };
export type BackupWarning = "noCopy" | "stale" | "restoreFailed" | "noRestore" | "failedSince";
export type BackupView = { readonly rows: BackupRow[]; readonly warnings: string[]; readonly empty: boolean };

const stamp = new Intl.DateTimeFormat("hr-HR", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Zagreb" });
const seconds = (ms: number) => (ms / 1000).toFixed(1).replace(".", ",");
const size = (bytes: number) => (bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.ceil(bytes / 1024)} kB`);
const when = (iso: string) => stamp.format(new Date(iso));

/** The rows and the warnings for one answer; `now` is passed in so a test fixes the clock. A missing fact says so. */
export function backupView(data: BackupsData, now: Date, staleAfterHours: number = BACKUP_STALE_AFTER_HOURS): BackupView {
  const b = t.backups;
  const { lastSuccess, lastRestore, lastFailure, offsite } = data;
  const warnings: string[] = [];
  const old = lastSuccess !== null && now.getTime() - Date.parse(lastSuccess.at) > staleAfterHours * 3_600_000;
  if (lastSuccess === null) warnings.push(b.warnings.noCopy);
  else if (old) warnings.push(b.warnings.stale(staleAfterHours));
  if (lastFailure !== null && (lastSuccess === null || Date.parse(lastFailure.at) > Date.parse(lastSuccess.at))) warnings.push(b.warnings.failedSince);
  if (lastRestore === null) warnings.push(b.warnings.noRestore);
  else if (!lastRestore.ok) warnings.push(b.warnings.restoreFailed);

  const rows: BackupRow[] = [
    lastSuccess === null
      ? { id: "lastCopy", label: b.lastCopy, value: b.never }
      : { id: "lastCopy", label: b.lastCopy, value: `${when(lastSuccess.at)}; ${b.detail(lastSuccess.databases, size(lastSuccess.bytes), seconds(lastSuccess.durationMs))}`, tone: old ? "bad" : "ok" },
    lastRestore === null
      ? { id: "lastRestore", label: b.lastRestore, value: b.never }
      : { id: "lastRestore", label: b.lastRestore, value: `${when(lastRestore.at)}; ${lastRestore.ok ? b.restoreOk(seconds(lastRestore.durationMs)) : b.restoreFailed}`, tone: lastRestore.ok ? "ok" : "bad" },
    offsite === null
      ? { id: "offsite", label: b.offsite, value: b.never }
      : { id: "offsite", label: b.offsite, value: `${b.offsiteStates[offsite.state]}, ${when(offsite.at)}`, ...(offsite.state === "off" ? {} : { tone: offsite.state === "verified" ? ("ok" as const) : ("bad" as const) }) },
    lastFailure === null
      ? { id: "lastFailure", label: b.lastFailure, value: b.never }
      : { id: "lastFailure", label: b.lastFailure, value: `${when(lastFailure.at)}; ${b.failureReasons[lastFailure.reason]}` },
  ];
  return { rows, warnings, empty: lastSuccess === null && lastRestore === null && lastFailure === null && offsite === null };
}
