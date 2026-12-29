"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";

import { messagesHr as t } from "../../lib/i18n/messages.hr";
import { useLocalSaveRead, useLocalStatus } from "./LocalDocument";
import { levelAnnouncement, saveLevelOf, waitingText, type SaveLevel } from "./save-level";
import { SaveStateMirror } from "./save-state/save-state-store";
import { laterInstant, saveStateHr } from "./save-state/save-state-view";
import StatusBar, { statusSaveOf } from "./StatusBar";

/**
 * The status bar bound to the page's document provider (WEB-14b).
 *
 * `evidence`: the provider was given the assignment, so its saver is the
 * EvidenceSession. "Na poslužitelju" needs that session's `receiptVerified`
 * (INT-11): a receipt passed the Ed25519 check in this page session. A SYNCED
 * state without it, such as one read back from the journal, shows as saved
 * on the device. Without `evidence` the local saver never sends and nothing
 * is verified.
 *
 * With `online` (ED-01c, NF2-P2): only a change of level is announced, and
 * offline the chip says how many changes wait (`pending`, from the journal).
 */
export default function StatusBarLive({
  evidence,
  lastSignedAt,
  length,
  online,
  pending = null,
  liveWords = false,
  onRecorded,
  trailing,
  zoom,
  profile,
  children,
}: {
  /** STUD-3: the faculty's short name for the package bar's label; see StatusBar `profile`. */
  profile?: string | null;
  /** STUD-3: the student package's bar (words, text size at the right, the rest in "..."); see StatusBar `zoom`. */
  zoom?: ReactNode;
  evidence: boolean;
  /** R-51: the server's minute of the last signed save when the work was opened, until a receipt arrives here. */
  lastSignedAt?: string;
  length?: ComponentProps<typeof StatusBar>["length"];
  online?: boolean;
  pending?: number | null;
  /** Count the words of the open text live instead of taking `length.words` (the host passes null). */
  liveWords?: boolean;
  /** S1 (prototype): "Što se bilježi" after the save chip; the page opens its dialog. Absent: no button. */
  onRecorded?: () => void;
  /** S1 (prototype): at the right edge ("Poruka sebi"). */
  trailing?: ReactNode;
  children?: ReactNode;
}) {
  const status = useLocalStatus();
  const shown = length && liveWords ? { ...length, words: status.loading ? null : status.words } : length;
  const { phase, state, receiptVerified, awaitingReply, localOnError, confirmedAt } = useLocalSaveRead();
  const waitingForReply = evidence && phase === "ready" && state === "ERROR" && awaitingReply;
  const save = online !== undefined && phase === "unavailable"
    ? { state: "ERROR", receiptSigned: false, blocked: false } as const
    : statusSaveOf({ phase, state: waitingForReply ? "LOCAL_DURABLE" : state, receiptVerifiedHere: evidence && receiptVerified });
  const level = saveLevelOf(save, online);
  // The announcement groups typing and local saves to stay quiet between keystrokes.
  // Never publish a device confirmation until the newest edit has actually been written.
  const writing = level === "device" && (save?.state === "EDITING" || save?.state === "SAVING_LOCAL");
  const said = useLevelAnnouncement(level, writing, localOnError === true);
  return (
    <>
    {/* ED-OGL-6 §12: the level, mirrored for the top bar's "Spremanje" dialog (display only). */}
    <SaveStateMirror level={writing ? "writing" : level} blocked={save?.blocked === true} confirmedAt={laterInstant(confirmedAt, lastSignedAt)} />
    <StatusBar save={save} awaitingReply={waitingForReply} length={shown} online={online} said={said} trailing={trailing} zoom={zoom} profile={profile}
      afterSave={onRecorded && <button type="button" data-status-act="recorded" title={t.workspace.recordedOpen} aria-haspopup="dialog" onClick={onRecorded}>{t.workspace.recordedOpen}</button>}
      waiting={pending !== null && pending > 0 ? waitingText(pending) : null}>{children}</StatusBar>
    </>
  );
}

/** The sheet alerts on initial local failures and conflicts, but leaves a refused send to this region. */
function useLevelAnnouncement(level: SaveLevel | null, writing: boolean, localOnError: boolean): string | null {
  const lastRef = useRef<SaveLevel | null>(null);
  const wasWriting = useRef(false);
  const [said, setSaid] = useState<{ level: SaveLevel; text: string } | null>(null);
  useEffect(() => {
    if (writing) {
      wasWriting.current = true;
      setSaid(null);
      return;
    }
    // A stopped recorder stays at ERROR while the local write finishes.
    // LocalEditor displays that confirmation outside its alert.
    const confirmedSendError = level === "error" && localOnError;
    if (!wasWriting.current && lastRef.current === level && !confirmedSendError) return;
    const problemAfterWrite = wasWriting.current && (level === "error" || level === "offline" || level === "conflict");
    const text = confirmedSendError || problemAfterWrite
      ? t.workspace.saveLevel[level]
      : levelAnnouncement(lastRef.current, level);
    wasWriting.current = false;
    lastRef.current = level;
    setSaid(level && text ? { level, text } : null);
  }, [level, writing, localOnError]);
  if (writing || !said || said.level !== level) return null;
  return level === "error" && !localOnError ? saveStateHr.levels.error.body : said.text;
}
