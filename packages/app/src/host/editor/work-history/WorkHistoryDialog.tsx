"use client";

// ED-16 (NF2-P14): one dialog for the work's history. The list of saved versions ("Verzije rada (n)"),
// the text of one of them only for reading, and the way to the comparison of two submissions, a window
// of its own as in the sample (ED-OGL-26). While the work may be written, an opened version says what
// restoring it changes and ends with "Vrati ovu verziju"; that is the one place where a version is restored.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Dialog } from "@ductura/ui";

import { postTimeMachineCheckpoint, type CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { restoreMessages } from "../../student/document-history/restore/messages.hr";
import { restorableVersions } from "../../student/document-history/restore/model";
import type { Restoring } from "../../student/document-history/restore/use-restore";
import { ParagraphRestore } from "../../student/document-history/restore/ParagraphRestore";
import type { ParagraphRestoring } from "../../student/document-history/restore/use-paragraph-restore";
import type { TimeMachinePort } from "../../student/time-machine/model";
import { useRegion } from "../../settings/region/use-region";
import { historyReplayLink } from "../../shared/replay-entry/entry";
import type { PageFormat } from "@/components/editor/pages/page-format";
import { savedWork, type WorkBlocks } from "../../shared/work-paper/saved-work";
import { workHistoryHr as t } from "./messages.hr";
import { versionChange, type VersionChange } from "./version-change";
import { DeviceCopyRows, DeviceCopyView, type DeviceCopies, type DeviceCopy } from "./DeviceCopies";
import { ChangePaper, TextPaper } from "./VersionPaper";
import { VersionNoteField, VersionPair, type VersionNotesPort } from "./VersionExtras";
import { historyRows, refreshed, versionAt, withOlder, type HistoryRow, type NamedVersion, type VersionPages } from "./work-history";
import styles from "./WorkHistory.module.css";
import { OglEntry, OglIcon, OglNote, OglScope, oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { keepFocusRef } from "../keep-focus";

type List = VersionPages | "failed" | "signedOut" | null;
type Unread = "loading" | "failed" | "signedOut" | "unreadable";
type Text = WorkBlocks | Unread;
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
  readonly readCurrent?: () => WorkBlocks | null;
  /** The page rules of the work; the sheet of a version has the pages the editor gives it. */
  readonly format?: PageFormat;
  /** Only while the work may be written: an opened earlier version can be restored. */
  readonly restore?: Restoring;
  /** Only while the work may be written: one paragraph of an earlier version can be put back. */
  readonly paragraphs?: ParagraphRestoring;
  /** The texts of this device that are not in the work. */
  readonly deviceCopies?: DeviceCopies;
  /** What else belongs to the work's history, under its lists (imports). */
  readonly children?: ReactNode;
  /** The student's own notes on named versions; a teacher's history has none. */
  readonly notes?: VersionNotesPort;
};

/** A list read again keeps the older pages already asked for; a read that failed hides the list and says so. */
const again = (now: List, next: Exclude<List, null>): List =>
  (now === null || typeof now === "string" || typeof next === "string" ? next : refreshed(now, next));

type Compared = { readonly row: HistoryRow; readonly result: Unread | VersionChange };

export function WorkHistoryDialog({ open, onClose, documentId, port, onCompare, replayHref, canSave = false, readers = "unknown", saveCheckpoint = postTimeMachineCheckpoint, readCurrent, format, restore, paragraphs, notes, deviceCopies = [], children }: WorkHistoryDialogProps) {
  const { region, date } = useRegion("hr");
  const [selectedDevice, setDevice] = useState<DeviceCopy | null>(null);
  // Local ids can repeat in another person's journal. Only show the very object from this read.
  const device = selectedDevice !== null && typeof deviceCopies !== "string" && deviceCopies.includes(selectedDevice) ? selectedDevice : null;
  const [list, setList] = useState<List>(null);
  const [attempt, setAttempt] = useState(0);
  const [older, setOlder] = useState<"idle" | "loading" | "failed" | "done">("idle");
  const [day, setDay] = useState("");
  const [at, setAt] = useState("");
  const [atNote, setAtNote] = useState<string | null>(null);
  /** Grows when the list starts over (opened again, another work), so an older page asked for before that is dropped. */
  const session = useRef(0);
  const doneNote = useRef<HTMLParagraphElement>(null);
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
    session.current += 1;
    setOlder("idle");
    setDay("");
    setAt("");
    setAtNote(null);
    setList(null);
    setShown(null);
    setCompared(null);
    setDevice(null);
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
    void readList().then((next) => { if (live) setList((now) => again(now, next)); });
    return () => { live = false; };
  }, [open, readList, round]);

  const loadOlder = async () => {
    if (list === null || typeof list === "string" || port.older === undefined || older === "loading") return;
    const current = session.current;
    setOlder("loading");
    let read: Awaited<ReturnType<TimeMachinePort["versions"]>> = { kind: "unavailable" };
    try {
      read = await port.older(documentId, Math.min(...list.versions.map((v) => v.revision)));
    } catch {
      // The versions already read stay, and the button asks again.
    }
    if (current !== session.current) return;
    if (read.kind === "signedOut") setList("signedOut");
    if (read.kind !== "ready") { setOlder("failed"); return; }
    const page = { versions: read.versions, more: read.more === true };
    setList((now) => (now === null || typeof now === "string" ? now : withOlder(now, page)));
    setOlder(page.more ? "idle" : "done");
  };
  // The button goes with the last page; the focus goes to what says so, not out of the window.
  useEffect(() => { if (older === "done") doneNote.current?.focus(); }, [older]);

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
          setList((now) => again(now, read));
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
      text = read.kind === "ready" && read.revision === row.revision ? savedWork(read.document) ?? "unreadable"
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
        const old = savedWork(read.document);
        const current = readCurrent();
        // While the work may be written the change is told the way a restore makes it; otherwise from the version to the text now.
        result = old === null || current === null ? "unreadable"
          : restore !== undefined ? versionChange(current, old) : versionChange(old, current);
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
  // The day only narrows what is listed; the names above are counted over the whole list.
  const dates = new Map(list !== null && typeof list !== "string" ? list.versions.map((v) => [`${v.kind}${v.revision}`, date(v.savedMinute)]) : []);
  const dayOf = (row: HistoryRow) => dates.get(`${row.kind}${row.revision}`) ?? "";
  const days = [...new Set(rows.map(dayOf))];
  const chosenDay = days.includes(day) ? day : "";
  const listed = chosenDay === "" ? rows : rows.filter((row) => dayOf(row) === chosenDay);
  const sent = listed.filter((row) => row.kind === "submission");
  const copies = listed.filter((row) => row.kind === "checkpoint");
  const openRow = (row: HistoryRow) => { restore?.dismiss(); void (readCurrent !== undefined ? compare(row) : show(row)); };
  const openAt = () => {
    if (at === "" || list === null || typeof list === "string") return;
    const found = versionAt(list.versions, list.more, at, region);
    const row = rows.find((r) => r.revision === found);
    setAtNote(row !== undefined ? null : found === "older" ? t.atOlder : t.atNone);
    if (row !== undefined) openRow(row);
  };
  const rowList = (shownRows: readonly HistoryRow[]) => (
    <ul className={styles.list}>
      {shownRows.map((row) => (
        <li key={row.revision}>
          <OglEntry icon={row.kind === "submission" ? "FileCheck2" : "FileClock"} title={row.name}
            small={row.kind === "submission" ? `${row.day}, ${t.sentMark}`
              : row.restoredFrom === undefined ? row.day : `${row.day}, ${restoreMessages.restoredFrom(row.restoredFrom)}`}
            onClick={() => openRow(row)} />
        </li>
      ))}
    </ul>
  );
  const viewed = shown?.row ?? compared?.row ?? null;
  // A note belongs to a version the student named; the server refuses one anywhere else.
  const noteField = notes !== undefined && viewed !== null && list !== null && typeof list !== "string"
    && list.versions.some((v: NamedVersion) => v.kind === "checkpoint" && v.revision === viewed.revision && v.name !== undefined)
    ? <VersionNoteField key={`note-${viewed.revision}`} documentId={documentId} revision={viewed.revision} port={notes} /> : null;
  // An answer already read in the view goes with it; one that comes after leaving, or about another version, stands on the list.
  const leave = () => { setShown(null); setCompared(null); if (restore?.busy !== true && restore?.refusal?.from === viewed?.revision) restore?.dismiss(); };
  // Only an earlier version can be restored; the newest one is already the text of the work.
  const restorable = restore !== undefined && viewed !== null && list !== null && typeof list !== "string"
    && restorableVersions(list.versions).some((version) => version.revision === viewed.revision);
  // The header's X closes the dialog; the sample's buttons (retry, back) sit in the body's own foot. Only the two answers of a
  // restore stay in view under a long text, in the Dialog's own row.
  const foot = restorable ? null : <div className={o.foot}><button type="button" className={o.quiet} onClick={leave}><OglIcon name="History" />{t.back}</button></div>;
  const refused = restore?.refusal;
  const paragraphRows = restorable && paragraphs !== undefined ? <ParagraphRestore key={viewed.revision} revision={viewed.revision} restoring={paragraphs} replay={replay} /> : null;
  const restored = restore === undefined ? null : <RestoredLabels restore={restore} />;

  // Read from this device, so they stand here whatever the server answered about its versions.
  const deviceRows = <DeviceCopyRows copies={deviceCopies} day={(at) => t.day(at, region)} onOpen={setDevice} />;

  return (
    <Dialog open={open} sheet {...(viewed !== null || device !== null ? { wide: "paper" as const } : {})}
      title={device !== null ? t.versionTitle(t.deviceRow, t.day(device.at, region)) : viewed !== null ? t.versionTitle(viewed.name, viewed.day) : t.title} onClose={onClose}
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
      <div ref={keepFocusRef} className={styles.history} data-work-history>
        {viewed === null ? restored : null}
        {viewed === null && refused != null
          ? <OglNote role={refused.kind === "unchanged" ? "status" : "alert"}>{restoreMessages.notRestored(rows.find((row) => row.revision === refused.from)?.name ?? t.checkpoint(refused.from), restoreMessages.refusal[refused.kind])}</OglNote> : null}
        {viewed === null && device === null && (list === null || typeof list === "string") ? deviceRows : null}
        {device !== null ? <DeviceCopyView key={device.id} copy={device} format={format} onBack={() => setDevice(null)} />
          : list === null ? <p role="status" className={o.empty}>{t.loading}</p>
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
              <VersionPair key={`pair-${shown.row.revision}`} row={shown.row} rows={rows} documentId={documentId} version={port.version} format={format}>{(tool) => (<>
              <div className={styles.head}>
                <div className={`${o.flex} ${o.wrap}`}>
                  {readCurrent === undefined ? null
                    : <button type="button" className={o.soft} onClick={() => { const { row } = shown; setShown(null); void compare(row); }}><OglIcon name="Columns2" />{t.showChanges}</button>}
                  {typeof shown.text !== "string" && replayVersion(shown.row)}
                  {tool}
                </div>
              </div>
              <VersionTextView shown={shown} format={format} />
              </>)}</VersionPair>
              {paragraphRows}
              {noteField}
              {foot}
            </>
          )
          : compared !== null ? (
            <>
              <VersionPair key={`pair-${compared.row.revision}`} row={compared.row} rows={rows} documentId={documentId} version={port.version} format={format}>{(tool) => (
              <CurrentComparisonView compared={compared} restorable={restorable} format={format} tools={(
                <div className={`${o.flex} ${o.wrap}`}>
                  <button type="button" className={o.soft} onClick={() => void show(compared.row)}><OglIcon name="FileText" />{t.showText}</button>
                  {typeof compared.result !== "string" && replayVersion(compared.row)}
                  {tool}
                </div>
              )} />
              )}</VersionPair>
              {paragraphRows}
              {noteField}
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
              {days.length > 1 ? (
                <label className={`${o.field} ${styles.day}`}>
                  <span>{t.dayFilter}</span>
                  <select value={chosenDay} onChange={(e) => setDay(e.target.value)}>
                    <option value="">{t.allDays}</option>
                    {days.map((value) => <option key={value} value={value}>{value}</option>)}
                  </select>
                </label>
              ) : null}
              {rows.length > 0 ? (
                <form className={styles.copy} data-version-at="" onSubmit={(e) => { e.preventDefault(); openAt(); }}>
                  <label className={o.field}>
                    <span>{t.atLabel}</span>
                    <input type="datetime-local" value={at} onChange={(e) => { setAt(e.target.value); setAtNote(null); }} />
                  </label>
                  <button type="submit" className={o.soft} aria-disabled={at === ""}><OglIcon name="History" />{t.atOpen}</button>
                </form>
              ) : null}
              {atNote !== null ? <p role="status" className={styles.saveNote}>{atNote}</p> : null}
              {list.more ? (
                <div className={styles.older}>
                  <OglNote data-older-versions>{t.more}</OglNote>
                  {older === "failed" ? <OglNote role="alert">{t.olderFailed}</OglNote> : null}
                  {port.older === undefined ? null
                    : <button type="button" className={o.soft} aria-disabled={older === "loading"} onClick={() => void loadOlder()}><OglIcon name="History" />{older === "loading" ? t.loading : t.loadOlder}</button>}
                </div>
              ) : older === "done" ? <p ref={doneNote} tabIndex={-1} role="status" className={styles.saveNote}>{t.allLoaded}</p> : null}
              {deviceRows}
              {/* The sample's `showVersionHistory`: the sent versions, then the copies: name, save, their list and one note. */}
              <section aria-labelledby="work-history-list">
                <h3 id="work-history-list">{t.listTitle}</h3>
                {/* With an older page unread nobody here knows that none was sent; the note above says what is shown. */}
                {sent.length > 0 ? rowList(sent) : chosenDay === "" && list.more ? null : <div role="status" className={o.empty}>{chosenDay === "" ? t.empty : t.emptyDay}</div>}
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
      {/* A restore already sent cannot be called off, so the way out does not say that it is. */}
      <Button tone="quiet" onClick={onLeave}>{restore.busy ? t.back : restoreMessages.cancel}</Button>
      <Button busy={restore.busy} disabled={!restore.online} onClick={onRestore}>{refusal === "unavailable" ? restoreMessages.retry : restoreMessages.action}</Button>
    </>
  );
}

function CurrentComparisonView({ compared, restorable, format, tools }: { compared: Compared; restorable: boolean; format: PageFormat | undefined; tools: ReactNode }) {
  const { result, row } = compared;
  if (typeof result !== "string") return <ChangePaper key={row.revision} change={result} name={row.name} revision={row.revision} format={format} tools={tools} />;
  return (
    <>
      {tools}
      {result === "loading" ? <p role="status" className={o.empty}>{t.compareCurrentLoading}</p>
        : <OglNote role="alert">{result === "signedOut" ? t.signedOut : result === "unreadable" ? t.unreadable
          : restorable ? restoreMessages.diffUnavailable : t.compareCurrentFailed}</OglNote>}
    </>
  );
}

function VersionTextView({ shown: { text, row }, format }: { shown: Shown; format: PageFormat | undefined }) {
  if (text === "loading") return <p role="status" className={o.empty}>{t.loadingText}</p>;
  if (text === "signedOut") return <OglNote role="alert">{t.signedOut}</OglNote>;
  if (text === "failed") return <OglNote role="alert">{t.textFailed}</OglNote>;
  if (text === "unreadable") return <OglNote role="alert">{t.unreadable}</OglNote>;
  return <TextPaper work={text} name={row.name} revision={row.revision} format={format} />;
}
