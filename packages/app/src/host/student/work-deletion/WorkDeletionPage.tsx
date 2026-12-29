"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Dialog, hrCount, PageState, TextArea } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { signInHref } from "../../../../../../src/client/api.ts";
import { readArchive, type ArchiveOutcome, type ArchiveWork } from "../../../../../../src/client/student-archive.ts";
import {
  REASON_MAX, readDeletionRequests, readTrash, requestDeletion, restoreDraft, trashDraft,
  type DeletionActionOutcome, type DeletionAskOutcome, type DeletionRequest, type RequestsOutcome, type TrashOutcome,
} from "../../../../../../src/client/work-deletion.ts";

import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { MiniSheet } from "../courses/MiniSheet";
import { yearLabel } from "../courses/model";
import { courseSlot } from "../home/desk";
import { daysTo } from "../home/groups";
import { homeText } from "../home/messages.hr";
import { LookPage } from "../look/Look";
import { StudentDenied } from "../read/denied";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import { deletionText as t } from "./messages.hr";
import { deletionView, reasonLength, type DeletionView, type SubmittedRow } from "./model";
import look from "../look/look.module.css";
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
const courseOf = (work: ArchiveWork | null) => (work === null ? null : `${work.courseName}, ${yearLabel(work.academicYear)}`);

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

  /** The action of a row; while the server works it says so. */
  const action = (id: string, label: string, name: string, onClick: () => void, more: { busyLabel?: string; expanded?: boolean } = {}) => (
    <button type="button" className={`${look.link} ${styles.action}`} aria-label={`${label}: ${name}`} aria-busy={busy === id || undefined}
      disabled={busy !== null} aria-expanded={more.expanded} onClick={onClick}>
      {busy === id ? more.busyLabel ?? label : label}
    </button>
  );

  let body: ReactNode;
  if (failure === "signedOut") {
    body = <div className={look.state}><p role="status">{t.signedOut}</p><div className={styles.gap}><a className={look.btn} href={signInHref(appHref(base, WORK_DELETION_PATH))}>{t.signIn}</a></div></div>;
  } else if (failure === "denied") body = <div className={look.state}><StudentDenied base={base} /></div>;
  else if (view === null) {
    body = (
      <div className={look.state}>
        {failure === null ? <PageState kind="loading" label={t.loading} /> : (
          <><p role="alert">{t.unavailable}</p><div className={styles.gap}><button type="button" className={look.btn} onClick={() => { setFailure(null); setAttempt((n) => n + 1); }}>{t.retry}</button></div></>
        )}
      </div>
    );
  } else {
    const { drafts, trash, submitted } = view;
    body = (
      <>
        {failure === "unavailable" && (
          <div role="alert" className={look.notice}>
            {t.stale} <button type="button" className={look.link} onClick={() => { retried.current = true; setAttempt((n) => n + 1); }}>{t.retry}</button>
          </div>
        )}
        <div className={styles.flow}>
          <Section title={t.drafts.title} empty={drafts.length === 0 ? t.drafts.empty : null}>
            {drafts.map(({ documentId: id, work }) => (
              <Row key={id} work={work} mark={<MiniSheet kind="text" />}
                action={action(id, t.drafts.move, nameOf(work), () => setMoving({ id, name: nameOf(work) }), { busyLabel: t.drafts.moving })} />
            ))}
          </Section>
          <Section title={t.trash.title} empty={trash.length === 0 ? t.trash.empty : null} hint={t.trash.hint}>
            {trash.map(({ documentId: id, work, purgeAfter, restorable }) => (
              <Row key={id} work={work} mark={<DaysLeft until={restorable ? purgeAfter : null} />}
                state={(restorable ? t.trash.until : t.trash.expired)(region.dateTime(purgeAfter))}
                action={restorable
                  ? action(id, t.trash.restore, nameOf(work), () => void run(id, () => deps.restore(id), { done: t.trash.restored(nameOf(work)), refused: t.trash.refused, late: t.trash.late }), { busyLabel: t.trash.restoring })
                  : null} />
            ))}
          </Section>
          <Section title={t.submitted.title} empty={submitted.length === 0 ? t.submitted.empty : null}>
            {submitted.map((row) => {
              const { documentId: id, work, request, canAsk } = row;
              const open = canAsk && asking === id;
              return (
                <Row key={id} work={work} mark={<MiniSheet kind="sent" />} state={stateText(request, region.date)} waiting={request?.state === "pending"}
                  action={canAsk ? action(`open-${id}`, request === null ? t.submitted.ask : t.submitted.askAgain, nameOf(work), () => setAsking(open ? null : id), { expanded: open }) : null}>
                  {open ? (
                    <AskForm row={row} busy={busy === id} onCancel={() => setAsking(null)}
                      onSend={(reason) => void run(id, () => deps.ask(id, reason), { done: t.submitted.sent(nameOf(work)), refused: t.submitted.refused })} />
                  ) : null}
                </Row>
              );
            })}
          </Section>
        </div>
      </>
    );
  }

  return (
    <LookPage title={t.title} sub={t.lead} back={{ href: appHref(base, "/student/moji-radovi"), label: t.back }}>
      {note !== null && <p ref={noteRef} tabIndex={-1} role={note.tone} className={`${look.notice} ${styles.note}`}>{note.text}</p>}
      {body}
      {moving !== null && (
        <Dialog open title={t.drafts.confirmTitle} onClose={() => setMoving(null)} initialFocus={safe}
          actions={<>
            <button ref={safe} type="button" className={look.btn} onClick={() => setMoving(null)}>{t.cancel}</button>
            <button type="button" className={`${look.btn} ${look.main}`} onClick={() => move(moving)}>{t.drafts.move}</button>
          </>}>
          <p>{t.drafts.confirmBody(moving.name)}</p>
        </Dialog>
      )}
    </LookPage>
  );
}

/** The days a draft can still be taken back, large; an empty place once they are over. */
function DaysLeft({ until }: { until: string | null }) {
  const days = until === null ? null : daysTo(until, Date.now());
  return (
    <span className={look.day}>
      {days === null ? null : <><b>{days}</b><small>{hrCount(days, homeText.dayForms).replace(/^\S+\s/u, "")}</small></>}
    </span>
  );
}

/** One work: its sheet or its days, the name, the course and the state each on its own line, and what can be done. */
function Row({ work, mark, state, waiting = false, action, children }: { work: ArchiveWork | null; mark: ReactNode; state?: string; waiting?: boolean; action: ReactNode; children?: ReactNode }) {
  const course = courseOf(work);
  return (
    <li className={styles.row} data-slot={work === null ? "draft" : courseSlot(work.courseName)}>
      {mark}
      <div>
        <strong>{nameOf(work)}</strong>
        {course === null ? null : <p className={look.course}>{course}</p>}
        {state === undefined ? null : <p className={waiting ? undefined : look.quiet}>{state}</p>}
      </div>
      {action}
      {children}
    </li>
  );
}

function Section({ title, empty, hint, children }: { title: string; empty: string | null; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h2>{title}</h2>
      {empty === null ? <ul aria-label={title}>{children}</ul> : <p className={look.quiet}>{empty}</p>}
      {empty === null && hint !== undefined && <p className={look.told}>{hint}</p>}
    </section>
  );
}

function stateText(request: DeletionRequest | null, date: (instant: string) => string): string {
  if (request === null) return t.submitted.none;
  if (request.state === "pending") return t.submitted.pending(date(request.createdAt));
  return t.submitted[request.state](request.decidedAt === null ? null : date(request.decidedAt));
}

function AskForm({ row, busy, onSend, onCancel }: { row: SubmittedRow; busy: boolean; onSend: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState("");
  useUnsentSource((text) => (text === reason ? { fill: false, about: nameOf(row.work) } : null));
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
        <button type="submit" className={`${look.btn} ${look.main}`} disabled={busy} aria-busy={busy || undefined}>{busy ? t.submitted.sending : t.submitted.send}</button>
        <button type="button" className={look.btn} disabled={busy} onClick={cancel}>{t.cancel}</button>
      </p>
    </form>
  );
}
