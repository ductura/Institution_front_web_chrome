"use client";

// WEB-PRILOZI-ISTR: the "Prilozi" card of the editor (the Rad tab, above "Predaja rada"). The student adds a data set,
// questionnaire or code with its description, edits the description (expectedVersion, 409 conflict reloads), copies
// the reference for the list of literature and saves the file. Writes wait for the server's answer (DIZAJN-PRAVILA
// §3/4); once a submission fixes the package (state pending or confirmed) the card only shows it.
import { ActionRow, Button, Checkbox, Dialog, FileInput, PageState, Select, TextArea, TextField } from "@ductura/ui";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";

import { useLocalEditorIfAny } from "@/components/editor/LocalDocument";
import { goToSignIn } from "../../../../../../src/client/api.ts";
import { useOnline } from "../../../../../../src/client/online-status.ts";

import { WorkRow } from "../work/review/WorkRow";
import { AttachmentItem } from "./AttachmentItem";
import type { Save } from "./download";
import { attachmentsHr as t } from "./messages.hr";
import {
  ACCEPT, KINDS, LIMITS, base64Of, describe, draftOf, editable, fileProblem, totalBytes,
  type Attachment, type Draft, type DraftProblem, type FileProblem, type Kind,
} from "./model";
import { liveAttachmentsPort, type AttachmentsPort, type ListRead, type WriteRefusal } from "./port";
import { TextWatch, type TextStatus } from "./TextWatch";
import { useShown } from "./use-shown";

export type CardProps = {
  readonly assignmentId: string;
  /** The editor's own read-only state (submitted work); the server's package state closes the card too. */
  readonly readOnly?: boolean;
  readonly port?: AttachmentsPort;
  readonly onSignedOut?: () => void;
  readonly save?: Save;
};

type Mode = { readonly kind: "closed" } | { readonly kind: "add" } | { readonly kind: "edit"; readonly attachment: Attachment };

const REFUSAL: Record<Exclude<WriteRefusal, "signedOut">, string> = {
  alreadySubmitted: t.errors.alreadySubmitted,
  conflict: t.errors.conflict,
  invalid: t.errors.invalid,
  tooLarge: t.errors.tooLargeServer,
  forbidden: t.errors.forbidden,
  notFound: t.notFound,
  failed: t.errors.failed,
};

const problemText = (p: DraftProblem): string => p.field === "tooManyAuthors" ? t.errors.tooManyAuthors(p.count) : t.errors[p.field];
const fileText = (p: FileProblem): string => t.errors[p];

/** The card in the editor: its list is read once it is first on screen (useShown). */
export function AttachmentsCard(props: CardProps) {
  const [ref, shown] = useShown<HTMLDivElement>();
  return <div ref={ref} data-research-attachments={shown ? "shown" : "waiting"}>
    {shown ? <CardBody {...props} /> : <WorkRow icon="Paperclip" title={t.title} meta={t.loading} disabled />}
  </div>;
}

function CardBody({ assignmentId, readOnly = false, port: given, onSignedOut, save }: CardProps) {
  const port = useMemo(() => given ?? liveAttachmentsPort(), [given]);
  const signedOut = useCallback(() => (onSignedOut ?? (() => goToSignIn(`/student/radni-prostor/${encodeURIComponent(assignmentId)}`)))(), [onSignedOut, assignmentId]);
  const [read, setRead] = useState<ListRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<Mode>({ kind: "closed" });
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const inDocument = useLocalEditorIfAny() !== null;
  const [text, setText] = useState<TextStatus>("confirmed");
  useEffect(() => {
    let live = true;
    setRead(null);
    void port.list(assignmentId).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [port, assignmentId, attempt]);
  useEffect(() => { if (read?.kind === "signedOut") signedOut(); }, [read, signedOut]);
  const reload = () => setAttempt((n) => n + 1);

  // ED-RAD-POPIS: the card is one row of the Rad tab; the list and the form live in the dialog it opens.
  const row = (meta: string, onClick?: () => void) => <WorkRow icon="Paperclip" title={t.title} meta={meta} disabled={onClick === undefined} onClick={onClick} />;
  if (read === null) return row(t.loading);
  if (read.kind === "unavailable") return <>
    {row(t.unavailable, () => setDialog(true))}
    {dialog && <Dialog sheet open title={t.title} onClose={() => setDialog(false)}><PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={reload} /></Dialog>}
  </>;
  if (read.kind === "signedOut") return row(t.signedOut);
  if (read.kind === "notFound") return row(t.notFound);

  const { listing } = read;
  const open = !readOnly && editable(listing);
  const shown = open ? listing.attachments : listing.submission.state === "none" ? listing.attachments : listing.submission.attachments;
  const full = listing.attachments.length >= LIMITS.files;
  const room = LIMITS.totalBytes - totalBytes(listing.attachments);
  // Every answer that closes the form reads the list again: the server's list is the one shown.
  const done = (text: string) => { setMode({ kind: "closed" }); setNotice(text); reload(); };

  const body = (
    <>
      <p className="meta">{open ? t.lead : t.package.readOnly}</p>
      {open && <p className="meta">{t.count(listing.attachments.length, LIMITS.files)}</p>}
      {notice !== null && <p className="meta" role="status">{notice}</p>}
      {shown.length === 0 ? <p className="note">{open ? t.empty : t.emptyReadOnly}</p> : (
        <ul aria-label={t.title}>
          {shown.map((a) => <AttachmentItem key={a.attachmentId} attachment={a} file={port.file} onSignedOut={signedOut} save={save}
            action={open && mode.kind === "closed" ? <Button tone="quiet" size="small" onClick={() => { setNotice(null); setMode({ kind: "edit", attachment: a }); }}>{t.edit}</Button> : undefined} />)}
        </ul>
      )}
      {open && mode.kind === "closed" && (full ? <p className="note" role="status">{t.full}</p>
        : room <= 0 ? <p className="note" role="status">{t.totalFull}</p>
        : <Button tone="secondary" onClick={() => { setNotice(null); setMode({ kind: "add" }); }}>{t.add}</Button>)}
      {open && mode.kind !== "closed" && (
        <AttachmentForm key={mode.kind === "edit" ? mode.attachment.attachmentId : "add"} mode={mode} room={room} text={text}
          onCancel={() => setMode({ kind: "closed" })}
          onSubmit={async (draft, picked) => {
            const checked = describe(draft);
            if (!checked.ok) return problemText(checked.problem);
            const result = mode.kind === "edit"
              ? await port.describe(mode.attachment.attachmentId, mode.attachment.version, checked.value)
              : picked === null ? { kind: "refused", reason: "invalid" } as const
                : await port.add(assignmentId, picked, checked.value);
            if (result.kind === "ok") { done(mode.kind === "add" && !result.created ? t.existing : t.saved); return null; }
            if (result.reason === "signedOut") { signedOut(); return null; }
            if (result.reason === "conflict" || result.reason === "alreadySubmitted") { done(REFUSAL[result.reason]); return null; }
            return REFUSAL[result.reason];
          }} />
      )}
    </>
  );
  return <>
    {inDocument && <TextWatch onChange={setText} />}
    {row(t.count(shown.length, LIMITS.files), () => setDialog(true))}
    {dialog && <Dialog sheet open title={t.title} onClose={() => { setDialog(false); setMode({ kind: "closed" }); }}>{body}</Dialog>}
  </>;
}

type Picked = { readonly kind: Kind; readonly fileName: string; readonly contentBase64: string };

function AttachmentForm({ mode, room, text, onCancel, onSubmit }: {
  mode: Exclude<Mode, { kind: "closed" }>;
  room: number;
  /** GR-85: a queued file is sent by itself only once the text is on the server. */
  text: TextStatus;
  onCancel: () => void;
  /** Returns the message to show, or null when the card took over. */
  onSubmit: (draft: Draft, picked: Picked | null) => Promise<string | null>;
}) {
  const editing = mode.kind === "edit";
  const [draft, setDraft] = useState<Draft>(() => draftOf(editing ? mode.attachment.description : null));
  const [kind, setKind] = useState<Kind>("dataset");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [queued, setQueued] = useState<{ draft: Draft; picked: Picked } | null>(null);
  const waiting = queued !== null && text !== "confirmed" && text !== "signedOut";
  const online = useOnline();
  const fileId = useId();
  const spaceError = `${t.remaining(room)} ${t.errors.insufficientRoom}`;
  const live = useRef(true);
  // Strict mode runs setup, cleanup, setup: the second setup marks the form live again.
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const set = <K extends keyof Draft>(key: K) => (value: Draft[K]) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    let picked: Picked | null = null;
    if (!editing) {
      const problem = fileProblem(file);
      if (problem !== null) return setError(fileText(problem));
      if (file !== null && file.size > room) return setError(spaceError);
    }
    const checked = describe(draft);
    if (!checked.ok) return setError(problemText(checked.problem));
    setBusy(true);
    try {
      if (!editing && file !== null) picked = { kind, fileName: file.name.trim(), contentBase64: base64Of(new Uint8Array(await file.arrayBuffer())) };
    } catch {
      setBusy(false);
      return setError(t.errors.read);
    }
    if (picked !== null && text !== "confirmed" && text !== "elsewhere") setQueued({ draft, picked });
    else await send(draft, picked);
  };

  const send = async (sent: Draft, picked: Picked | null) => {
    const message = await onSubmit(sent, picked);
    if (!live.current) return;
    setBusy(false);
    if (message !== null) setError(message);
  };
  // The form that is closed while it waits takes the queued file with it: nothing is sent.
  useEffect(() => {
    if (queued === null || (text !== "confirmed" && text !== "signedOut")) return;
    setQueued(null);
    if (text === "confirmed") return void send(queued.draft, queued.picked);
    setBusy(false);
    setError(t.form.signedOut);
  });
  const sendAlone = () => {
    if (queued === null) return;
    setQueued(null);
    void send(queued.draft, queued.picked);
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate aria-label={editing ? t.form.editTitle : t.form.addTitle}>
      <h4>{editing ? t.form.editTitle : t.form.addTitle}</h4>
      {!editing && <>
        <label htmlFor={fileId}>{t.form.file}</label>
        <FileInput id={fileId} accept={ACCEPT} disabled={busy} aria-describedby={`${fileId}-hint`}
          onChange={(e) => {
            setFile(e.currentTarget.files?.[0] ?? null);
            if (error === spaceError || error === t.errors.tooLarge) setError(null);
          }} />
        <p className="meta" id={`${fileId}-hint`}>{t.form.fileHint} {t.remaining(room)}</p>
          <Select label={t.form.kind} value={kind} disabled={busy} onChange={(e) => setKind(e.currentTarget.value as Kind)}
          options={KINDS.map((k) => ({ value: k, label: t.kinds[k] }))} />
      </>}
        <TextField label={t.form.titleField} value={draft.title} required disabled={busy} onChange={(e) => set("title")(e.currentTarget.value)} />
        <TextArea label={t.form.authors} hint={t.form.authorsHint} value={draft.authors} rows={3} required disabled={busy}
          onChange={(e) => set("authors")(e.currentTarget.value)} />
        <TextField label={t.form.year} hint={t.form.yearHint} value={draft.year} inputMode="numeric" disabled={busy} onChange={(e) => set("year")(e.currentTarget.value)} />
        <TextField label={t.form.versionLabel} hint={t.form.versionHint} value={draft.versionLabel} disabled={busy} onChange={(e) => set("versionLabel")(e.currentTarget.value)} />
        <TextField label={t.form.description} value={draft.description} disabled={busy} onChange={(e) => set("description")(e.currentTarget.value)} />
        <TextField label={t.form.license} hint={t.form.licenseHint} value={draft.license} disabled={busy} onChange={(e) => set("license")(e.currentTarget.value)} />
        <Checkbox label={t.form.include} checked={draft.includeInSubmission} disabled={busy} onChange={(e) => set("includeInSubmission")(e.currentTarget.checked)} />
      {waiting && <div role="status">
        {text === "sending" ? <>
          <p className="meta">{online ? t.form.textSending : t.form.textOffline}</p><p className="meta">{t.form.waiting}</p>
        </> : <>
          <p className="meta">{text === "conflict" ? t.form.textConflict : t.form.textStuck}</p><p className="meta">{t.form.stuck}</p>
        </>}
      </div>}
      {error !== null && <p className="meta" role="alert">{error}</p>}
      <ActionRow>
        <Button type="submit" busy={busy && !waiting} disabled={waiting} busyLabel={t.form.saving}>{editing ? t.form.saveDescription : t.form.save}</Button>
        {waiting && text !== "sending" && <Button type="button" tone="secondary" onClick={sendAlone}>{t.form.sendAlone}</Button>}
        <Button type="button" tone="quiet" disabled={busy && !waiting} onClick={onCancel}>{t.form.cancel}</Button>
      </ActionRow>
    </form>
  );
}
