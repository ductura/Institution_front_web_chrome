// Two additions to an opened version (ED-POB-54): compare it with any other one, and the student's note on a named one.
import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import type { PageFormat } from "@/components/editor/pages/page-format";
import type { TimeMachinePort } from "../../student/time-machine/model";
import { putVersionNote, readVersionNotes, VERSION_NOTE_LIMIT, versionNoteText } from "../../../../../../src/client/version-notes";
import { OglNote, oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { workHistoryHr as t } from "./messages.hr";
import { ChangePaper } from "./VersionPaper";
import { versionChange, type VersionChange } from "./version-change";
import { savedWork } from "../../shared/work-paper/saved-work";
import type { HistoryRow } from "./work-history";
import styles from "./WorkHistory.module.css";

export type VersionNotesPort = { readonly read: typeof readVersionNotes; readonly put: typeof putVersionNote };
export const clientVersionNotesPort: VersionNotesPort = { read: readVersionNotes, put: putVersionNote };

type Pair = { readonly other: HistoryRow; readonly result: "loading" | "failed" | "signedOut" | "unreadable" | VersionChange };

/** The opened version with a choice of a second one; with a choice made, the difference between the two stands in its place. */
export function VersionPair({ row, rows, documentId, version, format, children }: {
  row: HistoryRow; rows: readonly HistoryRow[]; documentId: string; version: TimeMachinePort["version"]; format: PageFormat | undefined;
  /** The choice belongs to the row of tools of the shown version: its head would cover anything put above it. */
  children: (tool: ReactNode) => ReactNode;
}) {
  const [pair, setPair] = useState<Pair | null>(null);
  // The choice appears only on request: an opened version stays a page to read, without form controls.
  const [offered, setOffered] = useState(false);
  // The choice moves between the head of the page and the place of the loading text; the keyboard follows it unless the reader went to another field.
  const keepFocus = useCallback((element: HTMLSelectElement | null) => {
    if (element !== null && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? "")) element.focus();
  }, []);
  const others = rows.filter((other) => other.revision !== row.revision);
  if (others.length === 0) return children(null);
  const choose = async (revision: string) => {
    const other = others.find((candidate) => String(candidate.revision) === revision);
    if (other === undefined) return setPair(null);
    const pending: Pair = { other, result: "loading" };
    setPair(pending);
    let result: Pair["result"];
    try {
      // The difference is told from the earlier version to the later one, whichever of the two was opened.
      const [from, to] = other.revision < row.revision ? [other, row] : [row, other];
      const [a, b] = await Promise.all([version(documentId, from.revision), version(documentId, to.revision)]);
      if (a.kind === "signedOut" || b.kind === "signedOut") result = "signedOut";
      else if (a.kind !== "ready" || b.kind !== "ready" || a.revision !== from.revision || b.revision !== to.revision) result = "failed";
      else {
        const old = savedWork(a.document);
        const later = savedWork(b.document);
        result = old === null || later === null ? "unreadable" : versionChange(old, later);
      }
    } catch {
      result = "failed";
    }
    setPair((now) => (now === pending ? { other, result } : now));
  };
  const select = (
    <label className={`${o.field} ${styles.day}`}>
      <span>{t.compareWith(row.name)}</span>
      <select ref={keepFocus} data-version-pair="" value={pair === null ? "" : String(pair.other.revision)} onChange={(e) => void choose(e.target.value)}>
        <option value="">{t.compareNone}</option>
        {others.map((other) => <option key={other.revision} value={other.revision}>{`${other.name}, ${other.day}`}</option>)}
      </select>
    </label>
  );
  if (!offered) return children(<button type="button" className={o.soft} data-version-pair-open="" onClick={() => setOffered(true)}>{t.compareOther}</button>);
  if (pair === null) return children(select);
  const { result, other } = pair;
  const [from, to] = other.revision < row.revision ? [other, row] : [row, other];
  if (typeof result !== "string") return <ChangePaper key={`${from.revision}-${to.revision}`} change={result} name={from.name} label={t.comparePairTitle(from.name, to.name)} revision={to.revision} format={format} tools={select} />;
  return (
    <>
      {select}
      {result === "loading" ? <p role="status" className={o.empty}>{t.comparePairLoading}</p>
        : <OglNote role="alert">{result === "signedOut" ? t.signedOut : result === "unreadable" ? t.unreadable : t.comparePairFailed}</OglNote>}
    </>
  );
}

type Loaded = "loading" | "failed" | "signedOut" | { readonly saved: string };

export function VersionNoteField({ documentId, revision, port }: { documentId: string; revision: number; port: VersionNotesPort }) {
  const id = useId();
  const [loaded, setLoaded] = useState<Loaded>("loading");
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [answer, setAnswer] = useState<"saved" | "failed" | "signedOut" | null>(null);
  useEffect(() => {
    let live = true;
    void port.read(documentId).then((read) => {
      if (!live) return;
      if (read.kind !== "ready") return setLoaded(read.kind === "signedOut" ? "signedOut" : "failed");
      const saved = read.notes.get(revision) ?? "";
      setLoaded({ saved });
      setDraft(saved);
    });
    return () => { live = false; };
  }, [documentId, revision, port]);
  if (loaded === "loading") return null;
  if (typeof loaded === "string") return <OglNote role="alert">{loaded === "signedOut" ? t.signedOut : t.noteReadFailed}</OglNote>;
  const note = versionNoteText(draft);
  const save = async () => {
    setSaving(true);
    setAnswer(null);
    const result = await port.put(documentId, revision, note);
    setSaving(false);
    if (result.kind !== "saved") return setAnswer(result.kind === "signedOut" ? "signedOut" : "failed");
    setLoaded({ saved: result.note ?? "" });
    // What was typed while the request was running stays in the field.
    setDraft((now) => (now === draft ? result.note ?? "" : now));
    setAnswer("saved");
  };
  return (
    <form className={styles.copy} data-version-note="" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <label className={o.field} htmlFor={id}><span>{t.noteLabel}</span></label>
      <textarea id={id} rows={2} maxLength={VERSION_NOTE_LIMIT} value={draft} onChange={(e) => { setDraft(e.target.value); setAnswer(null); }} />
      <button type="submit" className={o.soft} disabled={saving || (note ?? "") === loaded.saved}>{t.noteSave}</button>
      {answer === null || (answer === "saved" && (note ?? "") !== loaded.saved) ? null : answer === "saved" ? <p role="status" className={o.empty}>{t.noteSaved}</p>
        : <OglNote role="alert">{answer === "signedOut" ? t.signedOut : t.noteSaveFailed}</OglNote>}
    </form>
  );
}
