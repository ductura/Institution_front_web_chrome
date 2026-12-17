"use client";

// ED-16 (NF2-P14): one dialog for the work's history. The list of saved versions ("Verzije rada (n)"),
// the text of one of them only for reading, and one comparison of the sent versions only (decision
// 2160, through the shared VersionComparison). Restoring a version is a separate step (P-15).
import { useEffect, useState } from "react";
import { Button, Checkbox, Dialog, DiffView, Notice } from "@ductura/ui";

import { postTimeMachineCheckpoint, type CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { VersionComparison } from "../../../../../../src/components/editor/diff/VersionComparison.tsx";
import type { ComparisonApi } from "../../../../../../src/components/editor/diff/comparison-read.ts";
import { versionText, type TimeMachinePort, type VersionText } from "../../student/time-machine/model";
import { comparisonHr } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import { workHistoryHr as t } from "./messages.hr";
import { compareWithCurrent, onlyChangedParts, type CurrentComparison } from "./compare-current";
import { historyRows, type HistoryRow } from "./work-history";
import rowStyles from "../dialogs-b/DialogsB.module.css";
import { CHEVRON, COLUMNS, FILE_CHECK, Glyph, INFO, PLAY_CIRCLE, SAVE } from "../dialogs-b/Glyph";
import styles from "./WorkHistory.module.css";

type List = { readonly rows: readonly HistoryRow[]; readonly more: boolean } | "failed" | "signedOut" | null;
type Text = VersionText | "loading" | "failed" | "signedOut";
type Shown = { readonly row: HistoryRow; readonly text: Text };

export type WorkHistoryDialogProps = {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly documentId: string;
  readonly port: TimeMachinePort;
  readonly client: ComparisonApi;
  readonly replayHref: string;
  /** Whether the work is still being written (the prototype offers "Spremi točku" only then). */
  readonly canSave?: boolean;
  readonly saveCheckpoint?: (documentId: string, name: string) => Promise<CheckpointResult>;
  /** The text now in the editor; without it a version is not offered for comparison with the current text. */
  readonly readCurrent?: () => VersionText;
};

type Compared = { readonly row: HistoryRow; readonly result: "loading" | "failed" | "signedOut" | "unreadable" | CurrentComparison };

export function WorkHistoryDialog({ open, onClose, documentId, port, client, replayHref, canSave = false, saveCheckpoint = postTimeMachineCheckpoint, readCurrent }: WorkHistoryDialogProps) {
  const [list, setList] = useState<List>(null);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Shown | null>(null);
  const [compared, setCompared] = useState<Compared | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [comparing, setComparing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState<{ readonly text: string; readonly ok: boolean } | null>(null);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setList(null);
    setShown(null);
    setCompared(null);
    setNaming(null);
    setComparing(false);
    setSaveNote(null);
    void port.versions(documentId)
      .then((read) => {
        if (!live) return;
        setList(read.kind === "ready" ? { rows: historyRows(read.versions, read.more === true), more: read.more === true }
          : read.kind === "signedOut" ? "signedOut" : "failed");
      })
      .catch(() => { if (live) setList("failed"); });
    return () => { live = false; };
  }, [open, documentId, port, attempt]);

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
        const read = await port.versions(documentId).catch(() => null);
        let listed = false;
        if (read !== null && read.kind === "ready") {
          const rows = historyRows(read.versions, read.more === true);
          setList({ rows, more: read.more === true });
          listed = rows.some((r) => r.revision === done.revision && r.name === name.slice(0, 80));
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
    setShown({ row, text: "loading" });
    let text: Text;
    try {
      const read = await port.version(documentId, row.revision);
      text = read.kind === "ready" ? versionText(read.document) : read.kind === "signedOut" ? "signedOut" : "failed";
    } catch {
      text = "failed";
    }
    setShown((now) => (now?.row.revision === row.revision ? { row, text } : now));
  };

  // The old text comes from the version route, the current one from the editor; both are read when asked.
  const compare = async (row: HistoryRow) => {
    if (readCurrent === undefined) return;
    setCompared({ row, result: "loading" });
    let result: Compared["result"];
    try {
      const read = await port.version(documentId, row.revision);
      if (read.kind !== "ready") result = read.kind === "signedOut" ? "signedOut" : "failed";
      else {
        const old = versionText(read.document);
        const current = readCurrent();
        result = old.kind === "ready" && current.kind === "ready" ? compareWithCurrent(old.blocks, current.blocks) : "unreadable";
      }
    } catch {
      result = "failed";
    }
    setCompared((now) => (now?.row.revision === row.revision ? { row, result } : now));
  };

  // Replay reads the writing record independently of the saved versions list.
  const replay = <a className={styles.topButton} href={replayHref}><Glyph d={PLAY_CIRCLE} />{t.replay}</a>;
  // The header's X closes the dialog; the footer keeps only what is not "close".
  const actions = list === "failed" ? <Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>
    : shown !== null ? <Button tone="secondary" onClick={() => setShown(null)}>{t.back}</Button>
    : compared !== null ? <><Button tone="secondary" onClick={() => setCompared(null)}>{t.back}</Button><Button tone="quiet" onClick={() => void show(compared.row)}>{t.showText}</Button></>
    : undefined;

  return (
    <Dialog open={open} sheet title={shown !== null ? t.readOnly(shown.row.name) : compared !== null ? t.compareCurrentTitle(compared.row.name) : t.title} onClose={onClose} actions={actions}>
      <div data-work-history>
        {list === null ? <p role="status">{t.loading}</p>
          : list === "failed" ? <><p role="alert">{t.failed}</p><div className={styles.top}>{replay}</div></>
          : list === "signedOut" ? <p role="alert">{t.signedOut}</p>
          : shown !== null ? <VersionTextView shown={shown} />
          : compared !== null ? <CurrentComparisonView compared={compared} />
          : (
            <>
              <div className={styles.top}>
                <button type="button" className={styles.topButton} aria-expanded={comparing} onClick={() => setComparing((v) => !v)}>
                  <Glyph d={COLUMNS} />{t.compareVersions}
                </button>
                {replay}
              </div>
              {comparing ? (
                <section className={`${styles.section} ${styles.compare}`} aria-labelledby="work-history-compare">
                  <h3 id="work-history-compare">{t.compareTitle}</h3>
                  <VersionComparison mode="with" client={client} documentId={documentId} replayHref={replayHref} />
                </section>
              ) : null}
              {/* The sample's `showVersionHistory`: the h3 "Poslane verzije" stands over the list or over its empty line. */}
              {list.rows.length === 0 ? (
                <section className={styles.section} aria-labelledby="work-history-list">
                  <h3 id="work-history-list">{t.listTitle}</h3>
                  <p role="status" className={styles.empty}>{t.empty}</p>
                </section>
              ) : (
                <section className={styles.section} aria-labelledby="work-history-list">
                  <h3 id="work-history-list">{t.listTitle}</h3>
                  {list.more ? <p data-older-versions>{t.more}</p> : null}
                  <ul className={styles.list}>
                    {list.rows.map((row) => (
                      <li key={row.revision}>
                        <button type="button" className={rowStyles.row} onClick={() => void (readCurrent !== undefined ? compare(row) : show(row))}>
                          <Glyph d={FILE_CHECK} />
                          <span className={rowStyles.rowText}><strong>{row.name}</strong><small>{row.day}</small></span>
                          <Glyph d={CHEVRON} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {canSave ? (
                <section className={styles.section} aria-labelledby="work-history-copies" data-save-point>
                  <h3 id="work-history-copies">{t.copiesTitle}</h3>
                  <form className={styles.copyForm} onSubmit={(e) => { e.preventDefault(); void savePoint(); }}>
                    <label>
                      <span>{t.copyLabel}</span>
                      <input type="text" placeholder={t.copyPlaceholder} value={naming ?? ""} maxLength={80}
                        onChange={(e) => setNaming(e.target.value)} />
                    </label>
                    <button type="submit" className={styles.topButton} aria-disabled={saving || (naming ?? "").trim().length < 1}><Glyph d={SAVE} />{saving ? t.saving : t.copySave}</button>
                  </form>
                  {saveNote !== null ? <p role={saveNote.ok ? "status" : "alert"}>{saveNote.text}</p> : null}
                  <p className={styles.copyInfo}><Glyph d={INFO} />{t.copyInfo}</p>
                </section>
              ) : null}
            </>
          )}
      </div>
    </Dialog>
  );
}
function CurrentComparisonView({ compared }: { compared: Compared }) {
  const { result } = compared;
  const [onlyChanged, setOnlyChanged] = useState(false);
  if (result === "loading") return <p role="status">{t.compareCurrentLoading}</p>;
  if (result === "signedOut") return <p role="alert">{t.signedOut}</p>;
  if (result === "failed") return <p role="alert">{t.compareCurrentFailed}</p>;
  if (result === "unreadable") return <p role="alert">{t.unreadable}</p>;
  return (
    <article className={styles.compare} aria-label={t.compareCurrentTitle(compared.row.name)} data-current-comparison={compared.row.revision}>
      <Notice>{compared.row.day}</Notice>
      {result.changed ? (
        <>
          <Checkbox label={comparisonHr.onlyChanges} checked={onlyChanged} onChange={(e) => setOnlyChanged(e.currentTarget.checked)} />
          <DiffView parts={onlyChangedParts(result, onlyChanged)} />
        </>
      ) : <p role="status">{t.compareCurrentNoChanges}</p>}
    </article>
  );
}

function VersionTextView({ shown }: { shown: Shown }) {
  const { text } = shown;
  if (text === "loading") return <p role="status">{t.loadingText}</p>;
  if (text === "signedOut") return <p role="alert">{t.signedOut}</p>;
  if (text === "failed") return <p role="alert">{t.textFailed}</p>;
  if (text.kind === "unreadable") return <p role="alert">{t.unreadable}</p>;
  return (
    <article aria-label={t.readOnly(shown.row.name)} data-version-text={shown.row.revision}>
      <Notice>{shown.row.day}</Notice>
      {text.blocks.length === 0 ? <p>{t.blank}</p>
        : text.blocks.map((b, i) => {
          // The version's own headings sit below the dialog's title: level 1 to 3 become h3 to h5.
          const Heading = (`h${(b.level ?? 1) + 2}`) as "h3" | "h4" | "h5";
          return b.kind === "heading" ? <Heading key={i}>{b.text}</Heading> : <p key={i}>{b.text}</p>;
        })}
    </article>
  );
}
