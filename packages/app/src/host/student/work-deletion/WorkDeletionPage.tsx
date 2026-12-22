"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, CalmRow, CalmRows, Dialog, PageFrame, PageState, TextArea } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { signInHref } from "../../../../../../src/client/api.ts";
import { readArchive, type ArchiveOutcome, type ArchiveWork } from "../../../../../../src/client/student-archive.ts";
import {
  REASON_MAX, readDeletionRequests, readTrash, requestDeletion, restoreDraft, trashDraft,
  type DeletionActionOutcome, type DeletionAskOutcome, type DeletionRequest, type RequestsOutcome, type TrashOutcome,
} from "../../../../../../src/client/work-deletion.ts";

import { useHost } from "../../context";
import { RowAction } from "../../institution/RowAction";
import { useRegion } from "../../settings/region/use-region";
import { StudentDenied } from "../read/denied";
import { deletionText as t } from "./messages.hr";
import { deletionView, reasonLength, type DeletionView, type SubmittedRow } from "./model";
import styles from "./WorkDeletion.module.css";

export const WORK_DELETION_PATH = "/student/moji-radovi/brisanje";

/** The reads and the actions of the page; tests hand in their own. */
export type WorkDeletionDeps = {
  readonly archive: () => Promise<ArchiveOutcome>;
  readonly trash: () => Promise<TrashOutcome>;
  readonly requests: () => Promise<RequestsOutcome>;
  readonly move: (documentId: string) => Promise<DeletionActionOutcome>;
  readonly restore: (documentId: string) => Promise<DeletionActionOutcome>;
  readonly ask: (documentId: string, reason: string) => Promise<DeletionAskOutcome>;
};

export const browserDeletionDeps = (): WorkDeletionDeps => ({
  archive: () => readArchive(),
  trash: () => readTrash(),
  requests: () => readDeletionRequests(),
  move: (id) => trashDraft(id),
  restore: (id) => restoreDraft(id),
  ask: (id, reason) => requestDeletion(id, reason),
});

type ReadFailure = "signedOut" | "denied" | "unavailable";
type Read = { readonly kind: "ok"; readonly view: DeletionView } | { readonly kind: ReadFailure };
type Note = { readonly tone: "status" | "alert"; readonly text: string };
type Texts = { readonly done: string; readonly refused: string; readonly late?: string };

async function readAll(deps: WorkDeletionDeps): Promise<Read> {
  const [archive, trash, requests] = await Promise.all([deps.archive(), deps.trash(), deps.requests()]);
  if (archive.kind === "ok" && trash.kind === "ok" && requests.kind === "ok") {
    return { kind: "ok", view: deletionView(archive.works, trash.drafts, requests.requests, new Date()) };
  }
  const kinds = [archive.kind, trash.kind, requests.kind];
  return { kind: kinds.includes("signedOut") ? "signedOut" : kinds.includes("denied") ? "denied" : "unavailable" };
}

const nameOf = (work: ArchiveWork | null) => work?.assignmentTitle ?? t.untitled;
const courseOf = (work: ArchiveWork | null) => (work === null ? [] : [`${work.courseName}, ${work.academicYear}`]);

/**
 * "Brisanje radova" (ARH-D2, D-299): a draft goes to the trash and back until its deadline; for a submitted work the
 * student asks and sees what the institution decided. Every action waits for the server, then the lists are read again;
 * when that read fails, the outcome, the last lists and an unsent reason stay.
 */
export default function WorkDeletionPage({ deps = browserDeletionDeps() }: { deps?: WorkDeletionDeps }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const [view, setView] = useState<DeletionView | null>(null);
  const [failure, setFailure] = useState<ReadFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [moving, setMoving] = useState<{ readonly id: string; readonly name: string } | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  const retried = useRef(false);
  useEffect(() => {
    let live = true;
    void readAll(deps).then((read) => {
      if (!live) return;
      setFailure(read.kind === "ok" ? null : read.kind);
      if (read.kind !== "ok") return;
      setView(read.view);
      // The pressed "Pokušaj ponovno" leaves with the notice, so the focus gets a place to go.
      if (retried.current) setNote({ tone: "status", text: t.refreshed });
      retried.current = false;
    });
    return () => { live = false; };
  }, [attempt]); // deps is fixed for the page's life; a new attempt reads again.
  // The pressed row can leave its list, so the focus goes to the outcome.
  useEffect(() => { if (note !== null) noteRef.current?.focus(); }, [note]);

  async function run(id: string, send: () => Promise<DeletionAskOutcome>, texts: Texts) {
    if (busy !== null) return;
    setBusy(id);
    setNote(null);
    const { kind } = await send();
    setBusy(null);
    if (kind === "signedOut") { setFailure(kind); return; }
    const settled = kind === "ok" ? texts.done : kind === "alreadyPending" || kind === "alreadyApproved" ? t.submitted[kind] : null;
    if (settled !== null) setAsking(null);
    setNote(settled !== null ? { tone: "status", text: settled } : {
      tone: "alert",
      text: kind === "refused" ? texts.refused : kind === "late" ? texts.late ?? texts.refused : t.failed[kind as keyof typeof t.failed],
    });
    retried.current = false;
    setAttempt((n) => n + 1);
  }

  const move = ({ id, name }: { id: string; name: string }) => {
    setMoving(null);
    void run(id, () => deps.move(id), { done: t.drafts.moved(name), refused: t.drafts.refused });
  };

  /** The shared quiet action; an arrow only when it opens something, and the busy label while the server works. */
  const action = (id: string, label: string, name: string, onClick: () => void, more: { busyLabel?: string; expanded?: boolean; opens?: boolean } = {}) => (
    <RowAction opens={more.opens ?? more.expanded !== undefined} aria-label={`${label}: ${name}`} aria-busy={busy === id || undefined}
      disabled={busy !== null} aria-expanded={more.expanded} onClick={onClick}>
      {busy === id ? more.busyLabel ?? label : label}
    </RowAction>
  );

  let body: ReactNode;
  if (failure === "signedOut") {
    body = <p role="status">{t.signedOut} <a className="btn" href={signInHref(appHref(base, WORK_DELETION_PATH))}>{t.signIn}</a></p>;
  } else if (failure === "denied") body = <StudentDenied base={base} />;
  else if (view === null) {
    body = failure === null ? <PageState kind="loading" label={t.loading} />
      : <><p role="alert">{t.unavailable}</p><Button onClick={() => { setFailure(null); setAttempt((n) => n + 1); }}>{t.retry}</Button></>;
  } else {
    const { drafts, trash, submitted } = view;
    body = (
      <>
        {failure === "unavailable" && (
          <div role="alert" className={styles.note}>
            {t.stale} <RowAction onClick={() => { retried.current = true; setAttempt((n) => n + 1); }}>{t.retry}</RowAction>
          </div>
        )}
        <Section title={t.drafts.title} empty={drafts.length === 0 ? t.drafts.empty : null}>
          {drafts.map(({ documentId: id, work }) => (
            <CalmRow key={id} className={styles.row} title={<Name>{nameOf(work)}</Name>} meta={<Lines of={courseOf(work)} />}
              actions={action(id, t.drafts.move, nameOf(work), () => setMoving({ id, name: nameOf(work) }), { busyLabel: t.drafts.moving, opens: true })} />
          ))}
        </Section>
        <Section title={t.trash.title} empty={trash.length === 0 ? t.trash.empty : null} hint={t.trash.hint}>
          {trash.map(({ documentId: id, work, purgeAfter, restorable }) => (
            <CalmRow key={id} className={styles.row} title={<Name>{nameOf(work)}</Name>}
              meta={<Lines of={[...courseOf(work), (restorable ? t.trash.until : t.trash.expired)(region.dateTime(purgeAfter))]} />}
              actions={restorable
                ? action(id, t.trash.restore, nameOf(work), () => void run(id, () => deps.restore(id), { done: t.trash.restored(nameOf(work)), refused: t.trash.refused, late: t.trash.late }), { busyLabel: t.trash.restoring })
                : undefined} />
          ))}
        </Section>
        <Section title={t.submitted.title} empty={submitted.length === 0 ? t.submitted.empty : null}>
          {submitted.map((row) => {
            const { documentId: id, work, request, canAsk } = row;
            const open = canAsk && asking === id;
            return (
              <CalmRow key={id} className={styles.row} title={<Name>{nameOf(work)}</Name>} meta={<Lines of={[...courseOf(work), stateText(request, region.date)]} />}
                actions={canAsk ? action(`open-${id}`, request === null ? t.submitted.ask : t.submitted.askAgain, nameOf(work), () => setAsking(open ? null : id), { expanded: open }) : undefined}
                details={open ? (
                  <AskForm row={row} busy={busy === id} onCancel={() => setAsking(null)}
                    onSend={(reason) => void run(id, () => deps.ask(id, reason), { done: t.submitted.sent(nameOf(work)), refused: t.submitted.refused })} />
                ) : undefined} />
            );
          })}
        </Section>
      </>
    );
  }

  return (
    <section className={`page ${styles.page}`} data-role="student">
      <PageFrame title={t.title} lede={t.lead} back={{ href: appHref(base, "/student/moji-radovi"), label: t.back }}>
        {note !== null && <p ref={noteRef} tabIndex={-1} role={note.tone} className={styles.note}>{note.text}</p>}
        {body}
      </PageFrame>
      {moving !== null && (
        <Dialog open title={t.drafts.confirmTitle} onClose={() => setMoving(null)} initialFocus={safe}
          actions={<>
            <RowAction ref={safe} onClick={() => setMoving(null)}>{t.cancel}</RowAction>
            <Button tone="primary" onClick={() => move(moving)}>{t.drafts.move}</Button>
          </>}>
          <p>{t.drafts.confirmBody(moving.name)}</p>
        </Dialog>
      )}
    </section>
  );
}

const Name = ({ children }: { children: string }) => <span className={styles.name}>{children}</span>;
/** The course and the state each on its own line; plain strings would run together into one word. */
const Lines = ({ of }: { of: readonly string[] }) => of.map((line) => <span key={line} className={styles.line}>{line}</span>);

function Section({ title, empty, hint, children }: { title: string; empty: string | null; hint?: string; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
      {empty === null && hint !== undefined && <p className={styles.empty}>{hint}</p>}
      {empty === null ? <CalmRows label={title}>{children}</CalmRows> : <p className={styles.empty}>{empty}</p>}
    </section>
  );
}

function stateText(request: DeletionRequest | null, date: (instant: string) => string): string {
  if (request === null) return t.submitted.none;
  return t.submitted[request.state](date(request.state === "pending" ? request.createdAt : request.decidedAt ?? request.createdAt));
}

function AskForm({ row, busy, onSend, onCancel }: { row: SubmittedRow; busy: boolean; onSend: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string>();
  const field = useRef<HTMLFormElement>(null);
  useEffect(() => { field.current?.querySelector("textarea")?.focus(); }, []);
  // The form leaves the page, so the focus goes back to the action that opened it.
  function cancel() {
    field.current?.closest("li")?.querySelector<HTMLElement>("[aria-expanded]")?.focus();
    onCancel();
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const wrong = reason.trim() === "" ? t.submitted.reasonMissing : reasonLength(reason) > REASON_MAX ? t.submitted.reasonLong : undefined;
    setError(wrong);
    if (wrong === undefined) onSend(reason);
    else field.current?.querySelector("textarea")?.focus();
  }
  return (
    <form ref={field} className={styles.form} onSubmit={submit} noValidate aria-label={`${t.submitted.ask}: ${nameOf(row.work)}`}>
      <TextArea label={t.submitted.reason} hint={t.submitted.reasonHint} error={error} busy={busy} value={reason} onChange={(e) => setReason(e.target.value)} />
      <p className={styles.formActions}>
        <Button type="submit" busy={busy} busyLabel={t.submitted.sending}>{t.submitted.send}</Button>
        <RowAction disabled={busy} onClick={cancel}>{t.cancel}</RowAction>
      </p>
    </form>
  );
}
