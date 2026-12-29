"use client";

// WEB-PRILOG-CRTEZ-VERZIJE: the "Crteži" card of the editor (Rad tab). The student adds a drawing, adds a new version
// of one (expectedVersion; 409 conflict reloads the list), sees the versions with the preview image and saves the
// original (DWG). Writes wait for the server's answer; once the work is submitted the card only shows.
import { FileInput } from "@ductura/ui";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { goToSignIn } from "../../../../../../src/client/api.ts";
import { OglButton, OglField, OglFoot, OglModal, oglStyles } from "../../../../../../src/components/editor/ogl-modal/OglModal";

import { WorkRow } from "../work/review/WorkRow";
import { DrawingItem } from "./DrawingItem";
import type { Save } from "./download";
import styles from "./drawings.module.css";
import { drawingsHr as t } from "./messages.hr";
import { ACCEPT, LIMITS, PREVIEW_ACCEPT, base64Of, describe, fileProblem, needsPreview, nextVersion, previewProblem, type Drawing, type FileProblem } from "./model";
import { liveDrawingsPort, type DrawingsPort, type ListRead, type Upload, type WriteRefusal } from "./port";
import { useShown } from "../attachments/use-shown";

export type CardProps = {
  readonly assignmentId: string;
  /** The editor's own read-only state (submitted work); the server's 409 closes writes too. */
  readonly readOnly?: boolean;
  readonly port?: DrawingsPort;
  readonly onSignedOut?: () => void;
  readonly save?: Save;
};

type Mode = { readonly kind: "closed" } | { readonly kind: "add" } | { readonly kind: "version"; readonly drawing: Drawing };

const REFUSAL: Record<Exclude<WriteRefusal, "signedOut">, string> = {
  alreadySubmitted: t.errors.alreadySubmitted,
  conflict: t.errors.conflict,
  invalid: t.errors.invalid,
  tooLarge: t.errors.tooLargeServer,
  forbidden: t.errors.forbidden,
  notFound: t.notFound,
  failed: t.errors.failed,
};

const PREVIEW_TEXT: Record<FileProblem, string> = {
  noFile: t.errors.previewMissing,
  emptyFile: t.errors.previewEmpty,
  tooLarge: t.errors.previewTooLarge,
  svgTooLarge: t.errors.previewSvgTooLarge,
  type: t.errors.previewType,
  fileName: t.errors.previewFileName,
};

/** The card in the editor: its list is read once it is first on screen (useShown). */
export function DrawingsCard(props: CardProps) {
  const [ref, shown] = useShown<HTMLDivElement>();
  return <div ref={ref} data-work-drawings={shown ? "shown" : "waiting"}>
    {shown ? <CardBody {...props} /> : <WorkRow icon="FileClock" title={t.title} meta={t.loading} disabled />}
  </div>;
}

function CardBody({ assignmentId, readOnly = false, port: given, onSignedOut, save }: CardProps) {
  const port = useMemo(() => given ?? liveDrawingsPort(), [given]);
  const signedOut = useCallback(() => (onSignedOut ?? (() => goToSignIn(`/student/radni-prostor/${encodeURIComponent(assignmentId)}`)))(), [onSignedOut, assignmentId]);
  const [read, setRead] = useState<ListRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<Mode>({ kind: "closed" });
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  useEffect(() => {
    let live = true;
    setRead(null);
    void port.list(assignmentId).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [port, assignmentId, attempt]);
  useEffect(() => { if (read?.kind === "signedOut") signedOut(); }, [read, signedOut]);
  const reload = () => setAttempt((n) => n + 1);

  const row = (meta: string, onClick?: () => void) => <WorkRow icon="FileClock" title={t.title} meta={meta} disabled={onClick === undefined} onClick={onClick} />;
  if (read === null) return row(t.loading);
  if (read.kind === "unavailable") return <>
    {row(t.unavailable, () => setDialog(true))}
    {dialog && <OglModal title={t.title} error={t.unavailable} onClose={() => setDialog(false)}><OglButton kind="soft" onClick={reload}>{t.retry}</OglButton></OglModal>}
  </>;
  if (read.kind === "signedOut") return row(t.signedOut);
  if (read.kind === "notFound") return row(t.notFound);

  const { drawings } = read;
  const done = (text: string) => { setMode({ kind: "closed" }); setNotice(text); reload(); };
  // The form takes the window over: the list and the form are never one under the other.
  const list = (
    <>
      <p className={oglStyles.note}>{readOnly ? t.readOnly : t.lead}</p>
      {notice !== null && <p role="status">{notice}</p>}
      {drawings.length === 0 ? <p className={oglStyles.empty}>{readOnly ? t.emptyReadOnly : t.empty}</p> : (
        <ul className={styles.list} aria-label={t.title}>
          {drawings.map((d) => <DrawingItem key={JSON.stringify([assignmentId, d.drawingId])} drawing={d} file={port.file} preview={port.preview} onSignedOut={signedOut} look="editor" save={save}
            action={!readOnly && d.versions.length < LIMITS.versions
              ? <OglButton kind="soft" onClick={() => { setNotice(null); setMode({ kind: "version", drawing: d }); }}>{t.addVersion}</OglButton> : undefined} />)}
        </ul>
      )}
      {!readOnly && drawings.length < 50 && <OglFoot><OglButton kind="primary" onClick={() => { setNotice(null); setMode({ kind: "add" }); }}>{t.add}</OglButton></OglFoot>}
    </>
  );
  const body = readOnly || mode.kind === "closed" ? list : (
    <DrawingForm key={mode.kind === "version" ? mode.drawing.drawingId : "add"} mode={mode} onCancel={() => setMode({ kind: "closed" })}
      onSubmit={async (form, upload) => {
        const result = mode.kind === "version"
          ? await port.addVersion(mode.drawing.drawingId, nextVersion(mode.drawing), form.summary ?? "", upload)
          : await port.add(assignmentId, form.title ?? "", form.summary, upload);
        if (result.kind === "ok") { done(mode.kind === "add" && !result.created ? t.existing : t.saved); return null; }
        if (result.reason === "signedOut") { signedOut(); return null; }
        if (result.reason === "conflict" || result.reason === "alreadySubmitted") { done(REFUSAL[result.reason]); return null; }
        return REFUSAL[result.reason];
      }} />
  );
  return <>
    {row(t.count(drawings.length), () => setDialog(true))}
    {dialog && <OglModal wide title={t.title} onClose={() => { setDialog(false); setMode({ kind: "closed" }); }}>{body}</OglModal>}
  </>;
}

async function bytesOfFile(file: File): Promise<string> {
  return base64Of(new Uint8Array(await file.arrayBuffer()));
}

function DrawingForm({ mode, onCancel, onSubmit }: {
  mode: Exclude<Mode, { kind: "closed" }>;
  onCancel: () => void;
  /** Returns the message to show, or null when the card took over. */
  onSubmit: (form: { readonly title: string | null; readonly summary: string | null }, upload: Upload) => Promise<string | null>;
}) {
  const adding = mode.kind === "add";
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<File | null>(null);
  const withPreview = file !== null && needsPreview(file.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileId = useId();
  const previewId = useId();
  const summaryId = useId();
  const form = useRef<HTMLFormElement>(null);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  // The button that opened the form is gone with the list, so the first field takes the focus.
  useEffect(() => { form.current?.querySelector("input")?.focus(); }, []);

  // A picture chosen for a DWG does not go with a PDF, PNG or SVG chosen after it.
  const chooseFile = (next: File | null) => {
    setFile(next);
    if (next === null || !needsPreview(next.name)) setPreview(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const fp = fileProblem(file);
    if (fp !== null) return setError(t.errors[fp]);
    const pp = withPreview ? previewProblem(preview) : null;
    if (pp !== null) return setError(PREVIEW_TEXT[pp]);
    const checked = describe({ title: adding ? title : null, summary, summaryRequired: !adding });
    if (!checked.ok) return setError(t.errors[checked.problem]);
    setBusy(true);
    let upload: Upload;
    try {
      upload = { fileName: (file as File).name.trim(), contentBase64: await bytesOfFile(file as File), previewBase64: !withPreview || preview === null ? null : await bytesOfFile(preview) };
    } catch {
      setBusy(false);
      return setError(t.errors.read);
    }
    const message = await onSubmit({ title: checked.title, summary: checked.summary }, upload);
    if (!live.current) return;
    setBusy(false);
    if (message !== null) setError(message);
  };

  return (
    <form ref={form} className={styles.form} onSubmit={(e) => void submit(e)} noValidate aria-label={adding ? t.form.addTitle : t.form.versionTitle}>
      <h3>{adding ? t.form.addTitle : `${t.form.versionTitle}: ${mode.drawing.title}`}</h3>
      {adding && <OglField name={t.form.titleField}><input type="text" value={title} required disabled={busy} onChange={(e) => setTitle(e.currentTarget.value)} /></OglField>}
      <div className={`${oglStyles.field} ${styles.file}`}>
        <span><label htmlFor={fileId}>{t.form.file}</label></span>
        <FileInput id={fileId} accept={ACCEPT} disabled={busy} aria-describedby={`${fileId}-hint`} onChange={(e) => chooseFile(e.currentTarget.files?.[0] ?? null)} />
        <small className={oglStyles.note} id={`${fileId}-hint`}>{t.form.fileHint}</small>
      </div>
      {withPreview && <div className={`${oglStyles.field} ${styles.file}`}>
        <span><label htmlFor={previewId}>{t.form.preview}</label></span>
        <FileInput id={previewId} accept={PREVIEW_ACCEPT} required disabled={busy} aria-describedby={`${previewId}-hint`} onChange={(e) => setPreview(e.currentTarget.files?.[0] ?? null)} />
        <small className={oglStyles.note} id={`${previewId}-hint`}>{t.form.previewHint}</small>
      </div>}
      <OglField name={t.form.summary}><input type="text" value={summary} required={!adding} disabled={busy} aria-describedby={summaryId} onChange={(e) => setSummary(e.currentTarget.value)} /></OglField>
      <small className={oglStyles.note} id={summaryId}>{t.form.summaryHint}</small>
      <p className={oglStyles.error} role="alert">{error ?? ""}</p>
      <OglFoot>
        <OglButton kind="quiet" disabled={busy} onClick={onCancel}>{t.form.cancel}</OglButton>
        <button type="submit" className={oglStyles.primary} disabled={busy}>{busy ? t.form.saving : t.form.save}</button>
      </OglFoot>
    </form>
  );
}
