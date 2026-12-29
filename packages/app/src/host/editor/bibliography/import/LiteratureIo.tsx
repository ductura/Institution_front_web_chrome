"use client";

import { Button, FileInput, Notice, Select } from "@ductura/ui";
import { useId, useMemo, useRef, useState } from "react";
import { exportText } from "@/components/editor/EarlierDraft";
import { createApi } from "../../../../../../../src/client/api.ts";
import {
  detectFormat, exportLiterature, FORMATS, importLiterature, isFormat, MAX_SOURCES, MAX_TEXT, previewFile,
  type ImportOutcome, type LiteratureCall, type LiteratureFormat, type Preview,
} from "./literature-io-model";
import { endNoteToCsl } from "./endnote";
import styles from "./LiteratureIo.module.css";
import { literatureIoHr as t } from "./messages.hr";

const PREVIEW_ROWS = 20;

type Props = {
  assignmentId: string;
  /** False when the work cannot be changed: the export stays, the import does not. */
  editable?: boolean;
  /** Tests give their own call; the page uses the shared client. */
  call?: LiteratureCall;
};

type Loaded = { name: string; text: string; format: LiteratureFormat | null; detected: boolean; endNote?: boolean };

const sharedCall = () => createApi();

const failure = (kind: Exclude<ImportOutcome["kind"], "done"> | "notFound") => t.errors[kind];

export function LiteratureIo({ assignmentId, editable = true, call }: Props) {
  return <section aria-label={t.heading} className={styles.stack}>
    {editable ? <ImportPart assignmentId={assignmentId} call={call} /> : <p>{t.readOnly}</p>}
    <ExportPart assignmentId={assignmentId} call={call} />
  </section>;
}

function ImportPart({ assignmentId, call }: Pick<Props, "assignmentId" | "call">) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [message, setMessage] = useState<{ text: string; alert: boolean } | null>(null);
  const [report, setReport] = useState<Extract<ImportOutcome, { kind: "done" }>["report"] | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const fileId = useId();
  const reading = useRef(0);
  const [loading, setLoading] = useState(false);

  // A text of up to 2 000 000 characters is read once per file and format, not at every render.
  const preview: Preview | null = useMemo(() => (loaded?.format ? previewFile(loaded.text, loaded.format) : null), [loaded?.text, loaded?.format]);

  const read = async (file: File | undefined) => {
    // A new selection drops the previous file at once and makes a late answer of an earlier read worthless.
    const mine = ++reading.current;
    setReport(null);
    setLoaded(null);
    setMessage(null);
    if (!file) return setLoading(false);
    setLoading(true);
    try {
      const text = await file.text();
      if (mine !== reading.current) return;
      setLoading(false);
      if (text.length > MAX_TEXT) return setMessage({ text: t.tooLarge, alert: true });
      const format = detectFormat(file.name, text);
      if (text.trimStart().startsWith("<") || (!format && /\.xml$/i.test(file.name))) {
        const result = endNoteToCsl(text, MAX_SOURCES);
        if ("error" in result) {
          const message = result.error === "unsupported" ? t.unsupportedEndNote(result.index)
            : result.error === "limit" ? t.endNoteLimit(MAX_SOURCES) : t.invalidEndNote;
          return setMessage({ text: message, alert: true });
        }
        if (result.text.length > MAX_TEXT) return setMessage({ text: t.tooLarge, alert: true });
        return setLoaded({ name: file.name, text: result.text, format: "csl-json", detected: true, endNote: true });
      }
      setLoaded({ name: file.name, text, format, detected: format !== null });
    } catch {
      if (mine !== reading.current) return;
      setLoading(false);
      setMessage({ text: t.readFailed, alert: true });
    }
  };

  const run = async () => {
    if (!loaded?.format || busy) return;
    setBusy(true);
    setMessage(null);
    const outcome = await importLiterature(call ?? sharedCall(), assignmentId, loaded.format, loaded.text);
    setBusy(false);
    if (outcome.kind !== "done") return setMessage({ text: failure(outcome.kind), alert: true });
    setReport(outcome.report);
    setLoaded(null);
    if (input.current) input.current.value = "";
  };

  const canRun = !loading && loaded?.format != null && (preview?.kind === "ok" || preview?.kind === "opaque") && !busy;
  return <div className={styles.stack}>
    <h3>{t.importTitle}</h3>
    <p>{t.importIntro}</p>
    <div className={styles.file}><label htmlFor={fileId}>{t.file}</label>
      <FileInput ref={input} id={fileId} accept=".bib,.ris,.json,.txt,.xml" onChange={(e) => void read(e.currentTarget.files?.[0])} /></div>
    {loaded?.endNote && <p>{t.endNoteDetected}</p>}
    {loaded && !loaded.endNote && <Select label={t.format} value={loaded.format ?? ""} placeholder={t.formatUnknown}
      hint={loaded.detected && loaded.format ? t.formatAuto(t.formatNames[loaded.format]) : undefined}
      options={FORMATS.map((f) => ({ value: f, label: t.formatNames[f] }))}
      onChange={(e) => { const v = e.currentTarget.value; setLoaded({ ...loaded, format: isFormat(v) ? v : null, detected: false }); }} />}
    {preview?.kind === "empty" && <Notice tone="warn">{t.previewEmpty}</Notice>}
    {preview?.kind === "opaque" && <Notice tone="warn">{t.previewOpaque(preview.count)}</Notice>}
    {preview?.kind === "unreadable" && <Notice tone="warn">{t.previewUnreadable}</Notice>}
    {preview?.kind === "ok" && <div className={styles.stack}>
      <h4>{t.previewHeading(preview.rows.length)}</h4>
      <p>{t.previewSummary(preview.usable, preview.problems)}</p>
      <ol className={styles.list}>
        {preview.rows.slice(0, PREVIEW_ROWS).map((r, i) => <li key={i}>
          {r.title || t.noTitle} — {r.authors || t.noAuthor}, {r.year ?? t.noYear}{r.problem && ` (${t.problem[r.problem]}${r.field ? `: ${r.field}` : ""})`}
        </li>)}
      </ol>
      {preview.rows.length > PREVIEW_ROWS && <p>{t.more(preview.rows.length - PREVIEW_ROWS)}</p>}
      <p>{t.previewNote}</p>
    </div>}
    {(preview?.kind === "opaque" || (preview?.kind === "ok" && preview.mayIncludeArticles)) && <p>{t.articleCheck}</p>}
    <div className={styles.row}>
      <Button disabled={!canRun} onClick={() => void run()}>{busy ? t.running : t.run}</Button>
    </div>
    {message && <p role={message.alert ? "alert" : "status"}>{message.text}</p>}
    {report && <div className={styles.stack} role="status">
      <p>{t.done(report.imported, report.duplicates)}</p>
      {report.rejected.length > 0 && <>
        <p>{t.rejectedHeading(report.rejected.length)}</p>
        <ul className={styles.list}>
          {report.rejected.map((r) => <li key={`${r.index}-${r.reason}`}>{t.rejectedRow(r.index + 1, t.reasons[r.reason], r.field)}</li>)}
        </ul>
      </>}
    </div>}
  </div>;
}

function ExportPart({ assignmentId, call }: Pick<Props, "assignmentId" | "call">) {
  const [busy, setBusy] = useState<LiteratureFormat | null>(null);
  const [message, setMessage] = useState<{ text: string; alert: boolean } | null>(null);

  const run = async (format: LiteratureFormat) => {
    if (busy) return;
    setBusy(format);
    setMessage(null);
    const outcome = await exportLiterature(call ?? sharedCall(), assignmentId, format);
    setBusy(null);
    if (outcome.kind !== "done") return setMessage({ text: failure(outcome.kind), alert: true });
    if (outcome.count === 0) return setMessage({ text: t.exportEmpty, alert: false });
    exportText(outcome.text, outcome.fileName);
    setMessage({ text: t.exported(outcome.count, outcome.fileName), alert: false });
  };

  return <div className={styles.stack}>
    <h3>{t.exportTitle}</h3>
    <p>{t.exportIntro}</p>
    <div className={styles.row}>
      {FORMATS.map((f) => <Button key={f} tone="quiet" disabled={busy !== null} onClick={() => void run(f)}>
        {busy === f ? t.exporting : t.exportAs(t.formatNames[f])}</Button>)}
    </div>
    {message && <p role={message.alert ? "alert" : "status"}>{message.text}</p>}
  </div>;
}
