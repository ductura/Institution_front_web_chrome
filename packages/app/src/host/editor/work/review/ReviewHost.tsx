"use client";

// WEB-2121 (parity E§2.5 review2, mentor2/3): the Pregled card, the round notice,
// "Pošalji doradu", "Vrati na doradu" and the version comparison of the work
// page, composed from the built components. Reads only through src/client.
import { Button, Dialog } from "@ductura/ui";
import { useEffect, useState, type ComponentProps } from "react";

import { createApi } from "../../../../../../../src/client/api.ts";
import { fetchTextCheckConfig } from "../../../../../../../src/client/text-check-config.ts";
import { listRevisionRequests } from "../../../../../../../src/client/revision-requests.ts";
import { ReviewPanel } from "../../../../../../../src/components/editor/review/ReviewPanel.tsx";
import SendRevisionDialog from "../../../../../../../src/components/editor/revision/SendRevisionDialog.tsx";
import ReturnForRevisionDialog from "../../../../../../../src/components/teacher/revision/ReturnForRevisionDialog.tsx";
import { REVISION_ACTION_EVENT, requestedRevisionAction } from "../../../../../../../src/components/editor/review/revision-action.ts";
import { MyChanges, readMyChanges } from "../../comments/my-changes.tsx";
import { comparisonHr } from "../../../../../../../src/components/editor/diff/messages.hr.ts";
import { VersionComparison } from "../../../../../../../src/components/editor/diff/VersionComparison.tsx";
import { readSubmittedVersions, type ComparisonApi } from "../../../../../../../src/components/editor/diff/comparison-read.ts";

import { LIVE_PORT, compareOptions, roundNotice, roundOf, type RevisionPort, type RoundView } from "./review-model";
import styles from "./Review.module.css";
import { reviewHostHr as t } from "./messages.hr";

type Editor = ComponentProps<typeof ReviewPanel>["editor"];

/** The Pregled card: the checks the institution enabled for this assignment, or none read. */
export function ReviewCardHost({ editor, assignmentId, documentId }: { editor: Editor | null; assignmentId: string; documentId: string }) {
  const [ids, setIds] = useState<readonly string[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    void fetchTextCheckConfig(assignmentId).then((outcome) => {
      if (live) setIds(outcome.kind === "ok" ? outcome.config.enabledCheckIds : null);
    }).catch(() => { if (live) setIds(null); });
    return () => { live = false; };
  }, [assignmentId]);
  return <ReviewPanel editor={editor} documentId={documentId} enabledCheckIds={ids ?? null} loading={ids === undefined} />;
}

/** One read of the revision requests: the round and who is to act. */
export function useRound(documentId: string): RoundView {
  const [view, setView] = useState<RoundView>({ kind: "none" });
  useEffect(() => {
    let live = true;
    void listRevisionRequests(documentId).then((outcome) => {
      if (live) setView(outcome.kind === "ok" ? roundOf(outcome.requests) : { kind: "none" });
    });
    return () => { live = false; };
  }, [documentId]);
  return view;
}

/** The round of the last two submissions (work.submitted-round.get), then the choice of two versions. */
function Compare({ documentId }: { documentId: string }) {
  return (
    <>
      <section aria-label={t.roundTitle}><MyChanges workId={documentId} read={readMyChanges} /></section>
      <CompareVersions documentId={documentId} />
    </>
  );
}

function CompareVersions({ documentId }: { documentId: string }) {
  const [state, setState] = useState<"loading" | "none" | "one" | "error" | "ready">("loading");
  const [attempt, setAttempt] = useState(0);
  // The contract does not yet say a student may read these routes: a 403 is shown as waiting, not as an error.
  const [forbidden, setForbidden] = useState(false);
  const base = createApi() as unknown as (...a: unknown[]) => Promise<{ ok: boolean; status?: number }>;
  const client = (async (...args: unknown[]) => {
    const answer = await base(...args);
    if (!answer.ok && answer.status === 403) setForbidden(true);
    return answer;
  }) as unknown as ComparisonApi;
  useEffect(() => {
    let live = true;
    setState("loading");
    void readSubmittedVersions(client, documentId).then((read) => {
      if (!live) return;
      if (read.kind !== "ready") return setState("error");
      const sent = compareOptions(read.value).length;
      setState(sent === 1 ? "one" : sent < 2 ? "none" : "ready");
    });
    return () => { live = false; };
    // `client` is a fresh closure each render; the attempt asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, attempt]);
  if (forbidden) return <p role="status" className={styles.status}>{t.waitsForServer}</p>;
  if (state === "loading") return <p role="status" className={styles.status}>…</p>;
  if (state === "none" || state === "one") {
    return <p role="status" className={styles.status}>{state === "one" ? `${t.compareNone} ${t.compareOne}` : t.compareNone}</p>;
  }
  if (state === "error") {
    return <div><p role="alert" className={styles.alert}>{t.compareUnavailable}</p><Button tone="secondary" size="dense" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></div>;
  }
  return <VersionComparison client={client} documentId={documentId} mode="with" />;
}

/**
 * The actions of the Mentor card: the notice and "Pregled runde" for the teacher,
 * "Pošalji doradu" for the student, "Vrati na doradu" for the teacher, and the
 * comparison. An action the port does not carry says it is unavailable.
 */
export function RevisionActionsHost({ documentId, role, today, replayHref, port = LIVE_PORT }: {
  documentId: string; role: "student" | "teacher"; today: string; replayHref?: string | undefined; port?: RevisionPort;
}) {
  const view = useRound(documentId);
  const [dialog, setDialog] = useState<"send" | "return" | "compare" | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const notice = roundNotice(view, role, t.roundNotice);
  // ED-CIJELI D08: the Mentor card's "Pošalji doradu" opens this same dialog; only when the port can send.
  const canSend = role === "student" && port.send !== undefined;
  useEffect(() => {
    if (!canSend) return;
    const heard = (event: Event) => { if (requestedRevisionAction(event, "send")) setDialog("send"); };
    window.addEventListener(REVISION_ACTION_EVENT, heard);
    return () => window.removeEventListener(REVISION_ACTION_EVENT, heard);
  }, [canSend]);
  const close = () => setDialog(null);
  const unavailable = (text: string) => <p role="status" className={styles.status}>{text}</p>;
  return (
    <section className={styles.card} aria-label={t.cardTitle}>
      {notice && <p role="status" className={styles.notice}>{notice} <Button tone="ghost" size="dense" onClick={() => setDialog("compare")}>{t.roundOpen}</Button></p>}
      <div className={styles.row}>
        {role === "student" && (port.send
          ? <Button size="dense" onClick={() => setDialog("send")}>{t.send}</Button> : unavailable(t.sendUnavailable))}
        {role === "teacher" && (port.returnForRevision
          ? <Button size="dense" onClick={() => setDialog("return")}>{t.returnOpen}</Button> : unavailable(t.returnUnavailable))}
        <Button tone="secondary" size="dense" onClick={() => setDialog("compare")}>{t.compareOpen}</Button>
      </div>
      {done && <p role="status" className={styles.status}>{done}</p>}
      {port.send && <SendRevisionDialog documentId={documentId} open={dialog === "send"} onClose={close}
        summary={{ textChanged: true, resolved: 0, stillOpen: view.kind === "student-turn" ? view.open : 0 }}
        post={port.send} onSent={() => { close(); setDone(t.sent); }} />}
      {port.returnForRevision && <ReturnForRevisionDialog documentId={documentId} today={today} open={dialog === "return"} onClose={close}
        post={port.returnForRevision} onSent={() => { close(); setDone(t.returned); }} />}
      <Dialog open={dialog === "compare"} title={t.compareTitle} onClose={close}
        actions={<Button tone="quiet" onClick={close}>{t.close}</Button>}>
        {dialog === "compare" && <Compare documentId={documentId} />}
        {replayHref && <a href={replayHref}>{comparisonHr.replay}</a>}
      </Dialog>
    </section>
  );
}
