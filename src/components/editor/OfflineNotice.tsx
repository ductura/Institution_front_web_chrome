"use client";

/**
 * "Bez mreže" on /rad (F-8, DAN-211; design editor-v11: banner and status-bar
 * mark, text and icon, never colour alone).
 *
 * It says only that the browser has no network. Whether the text is on the
 * device is the save chip's to say; the banner repeats it only while the chip
 * shows a local state, and never says anything about the server. Writing
 * goes on as before: the editor and the journal do not read the network.
 */

import { useOnline } from "@/client/online-status";
import { messagesHr as t } from "@/lib/i18n/messages.hr";

import { useLocalSavingOnDevice } from "./LocalDocument";

/**
 * Under the top bar. The live region exists before its text does, so going
 * offline is announced once; coming back empties it.
 */
export function OfflineBanner() {
  const online = useOnline();
  const saving = useLocalSavingOnDevice();
  return (
    <div className="offline-banner" role="status">
      {online ? null : <p>{saving ? t.network.offlineSaving : t.network.offlineNotSaving}</p>}
    </div>
  );
}

/** Beside the save chip in the status bar; not live, the banner announces. */
export function OfflineChip() {
  if (useOnline()) return null;
  return (
    <span className="offline-chip">
      <OfflineIcon />
      {t.network.offline}
    </span>
  );
}

/** A struck-through signal: decoration only, the text carries the meaning. */
function OfflineIcon() {
  return (
    <svg className="offline-chip__icon" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h.01" /><path d="M8.5 16.429a5 5 0 0 1 7 0" /><path d="M5 12.859a10 10 0 0 1 5.17-2.69" /><path d="M19 12.859a10 10 0 0 0-2.007-1.523" /><path d="M2 8.82a15 15 0 0 1 4.177-2.643" /><path d="M22 8.82a15 15 0 0 0-11.288-3.764" /><path d="m2 2 20 20" />
    </svg>
  );
}
