"use client";

// WEB-PRILOG-CRTEZ-VERZIJE: the "Crteži" card of the editor (Rad tab). The student adds a drawing, adds a new version
// of one (expectedVersion; 409 conflict reloads the list), sees the versions with the preview image and saves the
// original (DWG). Writes wait for the server's answer; once the work is submitted the card only shows.
import { ActionRow, Button, FileInput, PageState, TextField } from "@ductura/ui";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { goToSignIn } from "../../../../../../src/client/api.ts";
import { OglEmpty, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";

import { WorkRow } from "../work/review/WorkRow";
import { DrawingItem } from "./DrawingItem";
import type { Save } from "./download";
import styles from "./drawings.module.css";
import { drawingsHr as t } from "./messages.hr";
import { ACCEPT, LIMITS, PREVIEW_ACCEPT, base64Of, describe, fileProblem, nextVersion, previewProblem, type Drawing, type FileProblem } from "./model";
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

const fileText = (p: FileProblem, preview: boolean): string => (preview && p === "type" ? t.errors.previewType : t.errors[p]);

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
    {dialog && <OglModal title={t.title} closeLabel={t.close} onClose={() => setDialog(false)}><PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={reload} /></OglModal>}
  </>;
  if (read.kind === "signedOut") return row(t.signedOut);
  if (read.kind === "notFound") return row(t.notFound);

  const { drawings } = read;
  const done = (text: string) => { setMode({ kind: "closed" }); setNotice(text); reload(); };
  const body = (
    <div className={styles.stack}>
      <OglNote>{readOnly ? t.readOnly : t.lead}</OglNote>
      {notice !== null && <p className="meta" role="status">{notice}</p>}
      {drawings.length === 0 ? <OglEmpty>{readOnly ? t.emptyReadOnly : t.empty}</OglEmpty> : (
        <ul className={styles.list} aria-label={t.title}>
          {drawings.map((d) => <DrawingItem key={d.drawingId} drawing={d} file={port.file} preview={port.preview} onSignedOut={signedOut} save={save}
            action={!readOnly && mode.kind === "closed" && d.versions.length < LIMITS.versions
              ? <Button tone="quiet" size="small" onClick={() => { setNotice(null); setMode({ kind: "version", drawing: d }); }}>{t.addVersion}</Button> : undefined} />)}
        </ul>
      )}
      {!readOnly && mode.kind === "closed" && drawings.length < 50 && <ActionRow><Button tone="secondary" onClick={() => { setNotice(null); setMode({ kind: "add" }); }}>{t.add}</Button></ActionRow>}
      {!readOnly && mode.kind !== "closed" && (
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
      )}
    </div>
  );
  return <>
    {row(t.count(drawings.length), () => setDialog(true))}
    {dialog && <OglModal title={t.title} closeLabel={t.close} onClose={() => { setDialog(false); setMode({ kind: "closed" }); }}>{body}</OglModal>}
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileId = useId();
  const previewId = useId();
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    const fp = fileProblem(file);
    if (fp !== null) return setError(fileText(fp, false));
    const pp = preview === null ? null : previewProblem(preview);
    if (pp !== null) return setError(fileText(pp, true));
    const checked = describe({ title: adding ? title : null, summary, summaryRequired: !adding });
    if (!checked.ok) return setError(t.errors[checked.problem]);
    setBusy(true);
    let upload: Upload;
    try {
      upload = { fileName: (file as File).name.trim(), contentBase64: await bytesOfFile(file as File), previewBase64: preview === null ? null : await bytesOfFile(preview) };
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
    <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate aria-label={adding ? t.form.addTitle : t.form.versionTitle}>
      <h4>{adding ? t.form.addTitle : `${t.form.versionTitle}: ${mode.drawing.title}`}</h4>
      {adding && <TextField label={t.form.titleField} value={title} required disabled={busy} onChange={(e) => setTitle(e.currentTarget.value)} />}
      <label htmlFor={fileId}>{t.form.file}</label>
      <FileInput id={fileId} accept={ACCEPT} disabled={busy} aria-describedby={`${fileId}-hint`} onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)} />
      <p className="meta" id={`${fileId}-hint`}>{t.form.fileHint}</p>
      <label htmlFor={previewId}>{t.form.preview}</label>
      <FileInput id={previewId} accept={PREVIEW_ACCEPT} disabled={busy} aria-describedby={`${previewId}-hint`} onChange={(e) => setPreview(e.currentTarget.files?.[0] ?? null)} />
      <p className="meta" id={`${previewId}-hint`}>{t.form.previewHint}</p>
      <TextField label={t.form.summary} hint={t.form.summaryHint} value={summary} required={!adding} disabled={busy} onChange={(e) => setSummary(e.currentTarget.value)} />
      {error !== null && <p className="meta" role="alert">{error}</p>}
      <ActionRow>
        <Button type="submit" busy={busy} busyLabel={t.form.saving}>{t.form.save}</Button>
        <Button type="button" tone="quiet" disabled={busy} onClick={onCancel}>{t.form.cancel}</Button>
      </ActionRow>
    </form>
  );
}
