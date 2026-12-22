"use client";

import { useEffect, useRef, useState } from "react";
import { Button, CalmRow, CalmRows, Dialog, PageState } from "@ductura/ui";

import { goToSignIn } from "@/client/api";
import { appHref } from "@/components/index";

import { useStepUp } from "../../auth/StepUp";
import { useHost } from "../../context";
import { RowAction } from "../../institution/RowAction";
import type { FailedKind } from "../../institution/reads";
import { useRegion } from "../../settings/region/use-region";
import { deletionRequestsMessages as t } from "./messages.hr";
import { decide, readRequests, type Decision, type DecisionProblem, type PendingRequest, type StepUpProblem } from "./read";
import styles from "./requests.module.css";

export const DELETION_REQUESTS_PATH = "/ustanova/zahtjevi-za-brisanje";

type Asked = { readonly decision: Decision; readonly request: PendingRequest };
type Note = { readonly kind: "done"; readonly decision: Decision } | { readonly kind: Exclude<DecisionProblem, "signedOut"> };

/** The server sends no title and no name; the start of the work's id tells two requests of one day apart. */
const markOf = (request: PendingRequest) => request.documentId.slice(0, 8);

/**
 * The requests that wait for the institution (ARH-D2, D-299). Each is approved or rejected after a confirmation;
 * the decision waits for the server and the list is read again.
 */
export default function DeletionRequestsPage() {
  const { base } = useHost();
  const region = useRegion("hr");
  const stepUp = useStepUp();
  const { confirm } = stepUp;
  const [requests, setRequests] = useState<readonly PendingRequest[] | null>(null);
  const [failure, setFailure] = useState<FailedKind | StepUpProblem | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const noteRef = useRef<HTMLParagraphElement>(null);
  const safe = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let live = true;
    void readRequests(confirm).then((read) => {
      if (!live) return;
      if (read.kind === "ok") setRequests(read.value);
      if (read.kind === "denied") setRequests(null);
      setFailure(read.kind === "ok" ? null : read.kind);
      if (read.kind === "signedOut") goToSignIn(appHref(base, DELETION_REQUESTS_PATH));
    });
    return () => { live = false; };
  }, [attempt, base, confirm]);
  // The decided row leaves the list, so the focus goes to the outcome.
  useEffect(() => { if (note !== null) noteRef.current?.focus(); }, [note]);

  const again = () => { setFailure(null); setAttempt((n) => n + 1); };

  async function send({ decision, request }: Asked) {
    if (working) return;
    // Closed first: the second-factor dialog may have to open in its place.
    setAsked(null);
    setNote(null);
    setWorking(true);
    const { kind } = await decide(decision, request.requestId, confirm);
    setWorking(false);
    if (kind === "signedOut") { goToSignIn(appHref(base, DELETION_REQUESTS_PATH)); return; }
    setNote(kind === "decided" ? { kind: "done", decision } : { kind });
    if (kind === "decided" || kind === "conflict" || kind === "gone" || kind === "unavailable") setAttempt((n) => n + 1);
  }

  if (requests === null) {
    // The second factor may be asked for before the first list is there.
    if (failure === null || failure === "signedOut") return <><PageState kind="loading" label={t.loading} />{stepUp.dialog}</>;
    if (failure === "denied") return <p role="alert">{t.denied}</p>;
    return (
      <>
        <p role="alert" className={styles.note}>
          {failure === "unavailable" ? t.unavailable : t.listStepUp[failure]}
          {failure === "enrol" && <> <a href={appHref(base, "/profil")}>{t.profile}</a></>}
        </p>
        {failure !== "enrol" && <Button onClick={again}>{t.retry}</Button>}
      </>
    );
  }

  const ask = (decision: Decision, request: PendingRequest) => (
    <RowAction opens disabled={working} aria-label={`${t[decision]}: ${t.row(region.date(request.createdAt))}, ${t.work(markOf(request))}`}
      onClick={() => setAsked({ decision, request })}>
      {t[decision]}
    </RowAction>
  );

  return (
    <div className={styles.page}>
      {note !== null && (
        <p ref={noteRef} tabIndex={-1} role={note.kind === "done" ? "status" : "alert"} className={styles.note}>
          {note.kind === "done" ? t.done[note.decision] : t.problems[note.kind]}
          {note.kind === "enrol" && <> <a href={appHref(base, "/profil")}>{t.profile}</a></>}
        </p>
      )}
      {failure !== null && failure !== "signedOut" && (
        <div role="alert" className={styles.note}>{t.stale} <RowAction onClick={again}>{t.retry}</RowAction></div>
      )}
      <section aria-busy={working || undefined}>
        <h2 className={styles.heading}>{t.list}</h2>
        {requests.length === 0 ? <p className={styles.empty}>{t.empty}</p> : (
          <CalmRows label={t.list}>
            {requests.map((request) => (
              <CalmRow key={request.requestId} className={styles.row}
                title={<span className={styles.name}>{t.row(region.date(request.createdAt))}</span>}
                meta={<><span className={styles.line}>{request.reason}</span><span className={styles.line}>{t.work(markOf(request))}</span></>}
                actions={<div className={styles.actions}>{ask("approve", request)}{ask("reject", request)}</div>} />
            ))}
          </CalmRows>
        )}
      </section>
      {asked !== null && (
        <Dialog open title={t.dialog[asked.decision].title} onClose={() => setAsked(null)} initialFocus={safe}
          actions={<>
            <RowAction ref={safe} onClick={() => setAsked(null)}>{t.cancel}</RowAction>
            <Button tone="primary" onClick={() => void send(asked)}>{t.dialog[asked.decision].confirm}</Button>
          </>}>
          <p className={styles.reason}>{asked.request.reason}</p>
          <p className={styles.about}>{t.about(region.dateTime(asked.request.createdAt), markOf(asked.request))}</p>
          <p>{t.dialog[asked.decision].body}</p>
        </Dialog>
      )}
      {stepUp.dialog}
    </div>
  );
}
