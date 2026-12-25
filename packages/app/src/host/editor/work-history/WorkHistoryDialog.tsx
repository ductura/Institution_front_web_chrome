"use client";

// ED-16 (NF2-P14): one dialog for the work's history. The list of saved versions ("Verzije rada (n)"),
// the text of one of them only for reading, and the way to the comparison of two submissions, a window
// of its own as in the sample (ED-OGL-26). While the work may be written, an opened version says what
// restoring it changes and ends with "Vrati ovu verziju"; that is the one place where a version is restored.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Checkbox, Dialog, DiffView } from "@ductura/ui";

import { postTimeMachineCheckpoint, type CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { restoreMessages } from "../../student/document-history/restore/messages.hr";
import { restorableVersions } from "../../student/document-history/restore/model";
import { changedParagraphs } from "../../student/document-history/restore/restore-diff";
import type { Restoring } from "../../student/document-history/restore/use-restore";
import { versionText, type TimeMachinePort, type Version, type VersionText } from "../../student/time-machine/model";
import { useRegion } from "../../settings/region/use-region";
import { historyReplayLink } from "../../shared/replay-entry/entry";
import { comparisonHr } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import { workHistoryHr as t } from "./messages.hr";
import { compareWithCurrent, onlyChangedParts, type CurrentComparison } from "./compare-current";
import { historyRows, type HistoryRow } from "./work-history";
import styles from "./WorkHistory.module.css";
import { OglEntry, OglIcon, OglNote, OglScope, oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";

type List = { readonly versions: readonly Version[]; readonly more: boolean } | "failed" | "signedOut" | null;
type Text = VersionText | "loading" | "failed" | "signedOut";
type Shown = { readonly row: HistoryRow; readonly text: Text };

export type CopyReaders = keyof typeof t.copyInfo;

export type WorkHistoryDialogProps = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly documentId: string;
  readonly port: TimeMachinePort;
  /** "Usporedi verzije": closes the history and opens the comparison of two submissions. */
  readonly onCompare: () => void;
  readonly replayHref: string;
  /** Whether the work is still being written (the prototype offers "Spremi točku" only then). */
  readonly canSave?: boolean;
  /** Who else reads the copies; "unknown" while the server has not said whether the work is a team's. */
  readonly readers?: CopyReaders;
  readonly saveCheckpoint?: (documentId: string, name: string) => Promise<CheckpointResult>;
  /** The text now in the editor; without it a version is not offered for comparison with the current text. */
  readonly readCurrent?: () => VersionText;
  /** Only while the work may be written: an opened earlier version can be restored. */
  readonly restore?: Restoring;
  /** What else belongs to the work's history, under its lists (imports). */
  readonly children?: ReactNode;
};

type Compared = { readonly row: HistoryRow; readonly result: "loading" | "failed" | "signedOut" | "unreadable" | CurrentComparison };

export function WorkHistoryDialog({ open, onClose, documentId, port, onCompare, replayHref, canSave = false, readers = "unknown", saveCheckpoint = postTimeMachineCheckpoint, readCurrent, restore, children }: WorkHistoryDialogProps) {
  const { region } = useRegion("hr");
  const [list, setList] = useState<List>(null);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);
  const [compared, setCompared] = useState<Compared | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState<{ readonly text: string; readonly ok: boolean } | null>(null);

  const readList = useCallback(async (): Promise<Exclude<List, null>> => {
    try {
      const read = await port.versions(documentId);
      return read.kind === "ready" ? { versions: read.versions, more: read.more === true }
        : read.kind === "signedOut" ? "signedOut" : "failed";
    } catch {
      return "failed";
    }
  }, [port, documentId]);

  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setList(null);
    setShown(null);
    setCompared(null);
    setNaming(null);
    setSaveNote(null);
    void readList().then((next) => { if (live) setList(next); });
    return () => { live = false; };
  }, [open, readList, attempt]);

  // A restore made the list older than the server's: it is read again where it stands, the open view stays.
  const round = restore?.round ?? 0;
  const seen = useRef(round);
  useEffect(() => {
    if (seen.current === round) return undefined;
    seen.current = round;
    if (!open) return undefined;
    let live = true;
    void readList().then((next) => { if (live) setList(next); });
    return () => { live = false; };
  }, [open, readList, round]);

  const savePoint = async () => {
    const name = (naming ?? "").trim();
    if (name.length < 1 || saving) return;
    setSaving(true);
    setSaveNote(null);
    let note: { text: string; ok: boolean } = { text: t.saveFailed, ok: false };
    try {
      const done = await saveCheckpoint(documentId, name.slice(0, 80));
      if (done.kind === "saved" || done.kind === "alreadySaved") {
        // The list is read again: a point made after the submission is not listed, so "saved" is said only
        // when the point is there under its name.
        const read = await readList();
        let listed = false;
        if (typeof read !== "string") {
          setList(read);
          listed = historyRows(read.versions, read.more).some((r) => r.revision === done.revision && r.name === name.slice(0, 80));
        }
        note = done.kind === "alreadySaved" ? { text: t.alreadySaved, ok: true }
          : listed ? { text: t.saved(name.slice(0, 80)), ok: true } : { text: t.savedHidden, ok: true };
        setNaming(null);
      } else if (done.kind === "noSavedRevision") note = { text: t.nothingSaved, ok: false };
      else if (done.kind === "signedOut") note = { text: t.signedOut, ok: false };
    } catch {
      // The note stays "not saved".
    }
    setSaving(false);
    setSaveNote(note);
  };

  const show = async (row: HistoryRow) => {
    // The text replaces the comparison. Back must return to the list even
    // when the comparison's version read is still in flight.
    setCompared(null);
    const pending: Shown = { row, text: "loading" };
    setShown(pending);
    let text: Text;
    try {
      const read = await port.version(documentId, row.revision);
      text = read.kind === "ready" && read.revision === row.revision ? versionText(read.document)
        : read.kind === "signedOut" ? "signedOut" : "failed";
    } catch {
      text = "failed";
    }
    setShown((now) => (now === pending ? { row, text } : now));
  };

  // The old text comes from the version route, the current one from the editor; both are read when asked.
  const compare = async (row: HistoryRow) => {
    if (readCurrent === undefined) return;
    const pending: Compared = { row, result: "loading" };
    setCompared(pending);
    let result: Compared["result"];
    try {
      const read = await port.version(documentId, row.revision);
      if (read.kind !== "ready" || read.revision !== row.revision) result = read.kind === "signedOut" ? "signedOut" : "failed";
      else {
        const old = versionText(read.document);
        const current = readCurrent();
        // While the work may be written the change is told the way a restore makes it; otherwise from the version to the text now.
        result = old.kind !== "ready" || current.kind !== "ready" ? "unreadable"
          : restore !== undefined ? compareWithCurrent(current.blocks, old.blocks) : compareWithCurrent(old.blocks, current.blocks);
      }
    } catch {
      result = "failed";
    }
    setCompared((now) => (now === pending ? { row, result } : now));
  };

  // Replay reads the writing record independently of the saved versions list.
  const replay = <a className={`${o.soft} ${styles.link}`} href={replayHref}><OglIcon name="CirclePlay" />{t.replay}</a>;
  // Only the verified replay can map a saved revision to a change. Pass the
  // selected revision, never its position in the list, text or saved minute.
  const replayVersion = (row: HistoryRow) => {
    const href = historyReplayLink(replayHref, row.revision);
    return href === null ? null : <a className={`${o.soft} ${styles.link}`} href={href}><OglIcon name="CirclePlay" />{t.replayVersion}</a>;
  };
  const rows = list !== null && typeof list !== "string" ? historyRows(list.versions, list.more, region) : [];
  const sent = rows.filter((row) => row.kind === "submission");
  const copies = rows.filter((row) => row.kind === "checkpoint");
  const rowList = (shownRows: readonly HistoryRow[]) => (
    <ul className={styles.list}>
      {shownRows.map((row) => (
        <li key={row.revision}>
          <OglEntry icon={row.kind === "submission" ? "FileCheck2" : "FileClock"} title={row.name}
            small={row.restoredFrom === undefined ? row.day : `${row.day}, ${restoreMessages.restoredFrom(row.restoredFrom)}`}
            onClick={() => { restore?.dismiss(); void (readCurrent !== undefined ? compare(row) : show(row)); }} />
        </li>
      ))}
    </ul>
  );
  const viewed = shown?.row ?? compared?.row ?? null;
  const leave = () => { setShown(null); setCompared(null); };
  // Only an earlier version can be restored; the newest one is already the text of the work.
  const restorable = restore !== undefined && viewed !== null && list !== null && typeof list !== "string"
    && restorableVersions(list.versions).some((version) => version.revision === viewed.revision);
  // The header's X closes the dialog; the sample's buttons (retry, back) sit in the body's own foot. Only the two answers of a
  // restore stay in view under a long text, in the Dialog's own row.
  const foot = restorable ? null : <div className={o.foot}><button type="button" className={o.quiet} onClick={leave}><OglIcon name="History" />{t.back}</button></div>;
  const restored = restore === undefined ? null : <RestoredLabels restore={restore} />;

  return (
    <Dialog open={open} sheet wide={viewed !== null} title={viewed !== null ? t.versionTitle(viewed.name, viewed.day) : t.title} onClose={onClose}
      actions={restorable && list !== null && typeof list !== "string" ? (
        <RestoreAnswers restore={restore} row={viewed} onLeave={leave} onRestore={() => {
          const { revision } = viewed;
          void restore.run(list.versions, revision).then((made) => {
            if (!made) return;
            setShown((now) => (now?.row.revision === revision ? null : now));
            setCompared((now) => (now?.row.revision === revision ? null : now));
          });
        }} />
      ) : undefined}>
      <OglScope />
      <div className={styles.history} data-work-history>
        {viewed === null ? restored : null}
        {list === null ? <p role="status" className={o.empty}>{t.loading}</p>
          : list === "failed" ? (
            <>
              <OglNote role="alert">{t.failed}</OglNote>
              <div className={`${o.flex} ${o.wrap}`}>{replay}</div>
              <div className={o.foot}><button type="button" className={o.primary} onClick={() => setAttempt((n) => n + 1)}>{t.retry}</button></div>
            </>
          )
          : list === "signedOut" ? <OglNote role="alert">{t.signedOut}</OglNote>
          : shown !== null ? (
            <>
              <div className={`${o.flex} ${o.wrap}`}>
                {readCurrent === undefined ? null
                  : <button type="button" className={o.soft} onClick={() => { const { row } = shown; setShown(null); void compare(row); }}><OglIcon name="Columns2" />{t.showChanges}</button>}
                {typeof shown.text !== "string" && shown.text.kind === "ready" && replayVersion(shown.row)}
              </div>
              <VersionTextView shown={shown} />
              {foot}
            </>
          )
          : compared !== null ? (
            <>
              <div className={`${o.flex} ${o.wrap}`}>
                <button type="button" className={o.soft} onClick={() => void show(compared.row)}><OglIcon name="FileText" />{t.showText}</button>
                {typeof compared.result !== "string" && replayVersion(compared.row)}
              </div>
              <CurrentComparisonView compared={compared} restorable={restorable} />
              {foot}
            </>
          )
          : (
            <>
              <div className={`${o.flex} ${o.wrap}`}>
                <button type="button" className={o.soft} aria-haspopup="dialog" onClick={onCompare}>
                  <OglIcon name="Columns2" />{t.compareVersions}
                </button>
                {replay}
              </div>
              {/* The sample's `showVersionHistory`: the sent versions, then the copies: name, save, their list and one note. */}
              <section aria-labelledby="work-history-list">
                <h3 id="work-history-list">{t.listTitle}</h3>
                {list.more ? <OglNote data-older-versions>{t.more}</OglNote> : null}
                {/* With an older page unread nobody here knows that none was sent; the note above says what is shown. */}
                {sent.length > 0 ? rowList(sent) : list.more ? null : <div role="status" className={o.empty}>{t.empty}</div>}
              </section>
              {canSave || copies.length > 0 ? (
                <section aria-labelledby="work-history-copies" data-save-point={canSave ? "" : undefined}>
                  <h3 id="work-history-copies">{t.copiesTitle}</h3>
                  {canSave ? (
                    <form className={styles.copy} onSubmit={(e) => { e.preventDefault(); void savePoint(); }}>
                      <label className={o.field}>
                        <span>{t.copyLabel}</span>
                        <input type="text" placeholder={t.copyPlaceholder} value={naming ?? ""} maxLength={80}
                          onChange={(e) => setNaming(e.target.value)} />
                      </label>
                      <button type="submit" className={o.soft} aria-disabled={saving || (naming ?? "").trim().length < 1}><OglIcon name="Save" />{saving ? t.saving : t.copySave}</button>
                    </form>
                  ) : null}
                  {saveNote !== null ? <p role={saveNote.ok ? "status" : "alert"} className={styles.saveNote}>{saveNote.text}</p> : null}
                  {copies.length === 0 ? null : rowList(copies)}
                  <OglNote>{t.copyInfo[readers]}</OglNote>
                </section>
              ) : null}
              {children}
            </>
          )}
      </div>
    </Dialog>
  );
}

/** One line for each restore made on this page: confirmed, waiting for the server, or never marked in the history. */
function RestoredLabels({ restore }: { restore: Restoring }) {
  return (
    <>
      {restore.announced === null ? null : <p role="status" className="visually-hidden">{restore.announced}</p>}
      {restore.restored.length === 0 ? null : (
        <ul className={styles.list} aria-label={restoreMessages.restoredList}>
          {restore.restored.map((label) => (
            <li key={label.at} data-restored-from={label.from} data-confirmed={label.confirmed} data-refused={label.refused === true}>
              <OglNote>{label.confirmed ? restoreMessages.restoredVersion(label.from)
                : label.refused ? restoreMessages.restoredRefused(label.from) : restoreMessages.restoredPending(label.from)}</OglNote>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The bar under an opened version. The button is the confirmation; the one sentence gives way to what stands in the restore's way. */
function RestoreAnswers({ restore, row, onLeave, onRestore }: { restore: Restoring; row: HistoryRow; onLeave: () => void; onRestore: () => void }) {
  const refusal = restore.refusal?.from === row.revision ? restore.refusal.kind : null;
  const alert = refusal !== null && refusal !== "unchanged";
  const said = !restore.online ? restoreMessages.offline : restore.busy ? restoreMessages.restoring
    : refusal !== null ? restoreMessages.refusal[refusal] : null;
  return (
    <>
      {said === null ? <p className={styles.barNote}>{restoreMessages.note}</p>
        : <p key={said} role={alert && restore.online && !restore.busy ? "alert" : "status"} className={styles.barNote}>{said}</p>}
      <Button tone="quiet" onClick={onLeave}>{restoreMessages.cancel}</Button>
      <Button busy={restore.busy} disabled={!restore.online} onClick={onRestore}>{refusal === "unavailable" ? restoreMessages.retry : restoreMessages.action}</Button>
    </>
  );
}

function CurrentComparisonView({ compared, restorable }: { compared: Compared; restorable: boolean }) {
  const { result } = compared;
  const [onlyChanged, setOnlyChanged] = useState(false);
  if (result === "loading") return <p role="status" className={o.empty}>{t.compareCurrentLoading}</p>;
  if (result === "signedOut") return <OglNote role="alert">{t.signedOut}</OglNote>;
  if (result === "failed") return <OglNote role="alert">{restorable ? restoreMessages.diffUnavailable : t.compareCurrentFailed}</OglNote>;
  if (result === "unreadable") return <OglNote role="alert">{t.unreadable}</OglNote>;
  return (
    <article className={styles.compare} aria-label={t.compareCurrentTitle(compared.row.name)} data-current-comparison={compared.row.revision}>
      <h3 className={o.group}>{t.compareCurrentHeading}</h3>
      {result.changed ? (
        <>
          {result.blocks.some((block) => block.unchanged)
            ? <Checkbox label={comparisonHr.onlyChanges} checked={onlyChanged} onChange={(e) => setOnlyChanged(e.currentTarget.checked)} /> : null}
          {/* A blank line between paragraphs, so each stands on its own. */}
          <DiffView parts={onlyChangedParts(result, onlyChanged).map((part) => (part.kind === "same" && part.text === "\n" ? { ...part, text: "\n\n" } : part))} counts={changedParagraphs(result.blocks)} />
        </>
      ) : <p role="status" className={o.empty}>{t.compareCurrentNoChanges}</p>}
    </article>
  );
}

function VersionTextView({ shown }: { shown: Shown }) {
  const { text } = shown;
  if (text === "loading") return <p role="status" className={o.empty}>{t.loadingText}</p>;
  if (text === "signedOut") return <OglNote role="alert">{t.signedOut}</OglNote>;
  if (text === "failed") return <OglNote role="alert">{t.textFailed}</OglNote>;
  if (text.kind === "unreadable") return <OglNote role="alert">{t.unreadable}</OglNote>;
  return (
    <article aria-label={t.readOnly(shown.row.name)} data-version-text={shown.row.revision}>
      {/* The sample's `.preview`: the version's text on paper, read only. */}
      <div className={styles.preview}>
        {text.blocks.length === 0 ? <p>{t.blank}</p>
          : text.blocks.map((b, i) => {
            // The version's own headings sit below the dialog's title: level 1 to 3 become h3 to h5.
            const Heading = (`h${(b.level ?? 1) + 2}`) as "h3" | "h4" | "h5";
            return b.kind === "heading" ? <Heading key={i}>{b.text}</Heading> : <p key={i}>{b.text}</p>;
          })}
      </div>
    </article>
  );
}
