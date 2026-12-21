"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, CalmRow, CalmRows, LinkArrow, PageFrame, PageState, TextArea } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { signInHref } from "../../../../../../src/client/api.ts";
import { readArchive, type ArchiveOutcome, type ArchiveWork } from "../../../../../../src/client/student-archive.ts";
import {
  REASON_MAX, readDeletionRequests, readTrash, requestDeletion, restoreDraft, trashDraft,
  type DeletionActionOutcome, type DeletionRequest, type RequestsOutcome, type TrashOutcome,
} from "../../../../../../src/client/work-deletion.ts";

import { useHost } from "../../context";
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
  readonly ask: (documentId: string, reason: string) => Promise<DeletionActionOutcome>;
};

export const browserDeletionDeps = (): WorkDeletionDeps => ({
  archive: () => readArchive(),
  trash: () => readTrash(),
  requests: () => readDeletionRequests(),
  move: (id) => trashDraft(id),
  restore: (id) => restoreDraft(id),
  ask: (id, reason) => requestDeletion(id, reason),
});

type Read = { readonly kind: "ok"; readonly view: DeletionView } | { readonly kind: "signedOut" } | { readonly kind: "denied" } | { readonly kind: "unavailable" };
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
 * student asks and sees what the institution decided. Every action waits for the server, then the lists are read again.
 */
export default function WorkDeletionPage({ deps = browserDeletionDeps() }: { deps?: WorkDeletionDeps }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const [read, setRead] = useState<Read | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let live = true;
    void readAll(deps).then((r) => { if (live) setRead(r); });
    return () => { live = false; };
  }, [attempt]); // deps is fixed for the page's life; a new attempt reads again.
  // The pressed row can leave its list, so the focus goes to the outcome.
  useEffect(() => { if (note !== null) noteRef.current?.focus(); }, [note]);

  async function run(id: string, send: () => Promise<DeletionActionOutcome>, texts: Texts) {
    if (busy !== null) return;
    setBusy(id);
    setNote(null);
    const { kind } = await send();
    setBusy(null);
    if (kind === "signedOut") { setRead({ kind }); return; }
    if (kind === "ok") setAsking(null);
    setNote(kind === "ok" ? { tone: "status", text: texts.done } : {
      tone: "alert",
      text: kind === "refused" ? texts.refused : kind === "late" ? texts.late ?? texts.refused : t.failed[kind],
    });
    setAttempt((n) => n + 1);
  }

  /** The one local row action until the shared one lands (#2776); an arrow only when it opens something. */
  const action = (id: string, label: string, name: string, onClick: () => void, more: { busyLabel?: string; expanded?: boolean } = {}) => (
    <Button size="small" tone="quiet" className={styles.rowAction} aria-label={`${label}: ${name}`} busy={busy === id} busyLabel={more.busyLabel}
      disabled={busy !== null && busy !== id} aria-expanded={more.expanded} onClick={onClick}>
      {label}{more.expanded !== undefined && <LinkArrow />}
    </Button>
  );

  let body: ReactNode;
  if (read === null) body = <PageState kind="loading" label={t.loading} />;
  else if (read.kind === "signedOut") {
    body = <p role="status">{t.signedOut} <a className="btn" href={signInHref(appHref(base, WORK_DELETION_PATH))}>{t.signIn}</a></p>;
  } else if (read.kind === "denied") body = <StudentDenied base={base} />;
  else if (read.kind !== "ok") {
    body = <><p role="alert">{t.unavailable}</p><Button onClick={() => { setRead(null); setAttempt((n) => n + 1); }}>{t.retry}</Button></>;
  } else {
    const { drafts, trash, submitted } = read.view;
    body = (
      <>
        <Section title={t.drafts.title} empty={drafts.length === 0 ? t.drafts.empty : null}>
          {drafts.map(({ documentId: id, work }) => (
            <CalmRow key={id} className={styles.row} title={<Name>{nameOf(work)}</Name>} meta={<Lines of={courseOf(work)} />}
              actions={action(id, t.drafts.move, nameOf(work), () => void run(id, () => deps.move(id), { done: t.drafts.moved(nameOf(work)), refused: t.drafts.refused }), { busyLabel: t.drafts.moving })} />
          ))}
        </Section>
        <Section title={t.trash.title} empty={trash.length === 0 ? t.trash.empty : null}>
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
        {note !== null && read?.kind === "ok" && <p ref={noteRef} tabIndex={-1} role={note.tone} className={styles.note}>{note.text}</p>}
        {body}
      </PageFrame>
    </section>
  );
}

const Name = ({ children }: { children: string }) => <span className={styles.name}>{children}</span>;
/** The course and the state each on its own line; plain strings would run together into one word. */
const Lines = ({ of }: { of: readonly string[] }) => of.map((line) => <span key={line} className={styles.line}>{line}</span>);

function Section({ title, empty, children }: { title: string; empty: string | null; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <h2 className={styles.heading}>{title}</h2>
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
        <Button tone="quiet" className={`${styles.rowAction} ${styles.cancel}`} disabled={busy} onClick={cancel}>{t.submitted.cancel}</Button>
      </p>
    </form>
  );
}
