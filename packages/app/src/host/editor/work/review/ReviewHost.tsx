"use client";

// WEB-2121 (parity E§2.5 review2, mentor2/3): the Pregled card, the round notice,
// "Pošalji doradu", "Vrati na doradu" and the version comparison of the work
// page (ED-RAD-POPIS: rows of the ogledni rad, the comparison one row that opens the shared dialog), composed from the built components. Reads only through src/client.
import { lazy, Suspense, useEffect, useMemo, useState, type ComponentProps } from "react";
import { createPortal } from "react-dom";

import { createApi } from "../../../../../../../src/client/api.ts";
import { fetchTextCheckConfig } from "../../../../../../../src/client/text-check-config.ts";
import { listRevisionRequests } from "../../../../../../../src/client/revision-requests.ts";
import SendRevisionDialog from "../../../../../../../src/components/editor/revision/SendRevisionDialog.tsx";
import { REVISION_ACTION_EVENT, requestedRevisionAction } from "../../../../../../../src/components/editor/review/revision-action.ts";
import { readMyChanges, type MyChangesRead } from "../../comments/my-changes.tsx";
import { SubmissionCompareDialog } from "../../compare/LazySubmissionCompareDialog";
import type { ComparisonApi } from "../../../../../../../src/components/editor/diff/comparison-read.ts";
import type { OglGlyph } from "../../../../../../../src/components/editor/ogl-dialog/glyphs.ts";

import { LIVE_PORT, changesLine, changesText, roundNotice, roundOf, type RevisionPort, type RoundView } from "./review-model";
import styles from "./Review.module.css";
import { WorkRow } from "./WorkRow";
import { reviewHostHr as t } from "./messages.hr";

// The work page also imports revision actions from here before the checks are opened.
// Students never open the teacher’s return dialog. Load it only for a selected submission.
// IDE-S8: the student's own list loads only when the send window opens; without it the sending still works.
const SendChecklist = lazy(() => import("../../left/send-checklist/SendChecklist").catch(() => ({ default: () => null })));
const ReturnForRevisionDialog = lazy(() => import("../../../../../../../src/components/teacher/revision/ReturnForRevisionDialog.tsx"));
const ReviewPanel = lazy(() => import("../../../../../../../src/components/editor/review/ReviewPanel.tsx")
  .then((module) => ({ default: module.ReviewPanel })));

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
  return (
    <Suspense fallback={<p role="status">{t.configLoading}</p>}>
      <ReviewPanel editor={editor} documentId={documentId} enabledCheckIds={ids ?? null} loading={ids === undefined} />
    </Suspense>
  );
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

/**
 * The actions of the Mentor card: the notice and "Pregled runde" for the teacher,
 * "Pošalji doradu" for the student, "Vrati na doradu" for the teacher, and the
 * comparison. An action the port does not carry says it is unavailable.
 */
export function RevisionActionsHost({ documentId, assignmentId, role, today, replayHref, submissionId, port = LIVE_PORT }: {
  documentId: string; /** Tells whether the last submission still waits for its receipt. */ assignmentId?: string; role: "student" | "teacher"; today: string; submissionId?: string; replayHref?: string | undefined; port?: RevisionPort;
}) {
  const view = useRound(documentId);
  const [dialog, setDialog] = useState<"send" | "return" | "compare" | null>(null);
  const [target, setTarget] = useState<{ documentId: string; expectedSubmissionId: string } | null>(null);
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
  // Built at the call, not here: this renders on the server too, where createApi() has no address.
  const client = useMemo((): ComparisonApi => (id, input) => createApi()(id, input), []);
  const [changes, setChanges] = useState<MyChangesRead | null>(null);
  useEffect(() => {
    let live = true;
    if (dialog === "compare") return undefined;
    void readMyChanges(documentId).then((read) => { if (live) setChanges(read); }).catch(() => { if (live) setChanges({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [documentId, dialog]);
  const line = changesLine(changes);
  const meta = line.kind === "count" ? changesText(line.n) : line.kind === "loading" ? t.compareLoading
    : line.kind === "none-sent" ? t.compareNoneSent : line.kind === "one-sent" ? t.compareOneSent
      : line.kind === "forbidden" ? t.waitsForServer : t.compareUnavailable;
  const unavailable = (icon: OglGlyph, title: string, text: string) => <WorkRow icon={icon} title={title} meta={text} disabled />;
  return (
    <section className={styles.list} aria-label={t.cardTitle}>
      {notice && <WorkRow icon="Eye" title={t.roundOpen} meta={notice} onClick={() => setDialog("compare")} />}
      {role === "student" && (port.send
        ? <WorkRow icon="Send" title={t.send} meta={t.sendHint} onClick={() => setDialog("send")} />
        : unavailable("Send", t.send, t.sendUnavailable))}
      {role === "teacher" && (port.returnForRevision && submissionId
        ? <WorkRow icon="Undo2" title={t.returnOpen} onClick={() => {
          setTarget({ documentId, expectedSubmissionId: submissionId }); setDialog("return");
        }} />
        : unavailable("Undo2", t.returnOpen, t.returnUnavailable))}
      <WorkRow icon="Columns2" title={t.compareOpen} meta={meta} onClick={() => setDialog("compare")} />
      {done && <p role="status" className={styles.status}>{done}</p>}
      {/* Also asked for from outside this card (requestRevisionAction), which can be hidden then: the window goes to the body. */}
      {port.send && typeof document !== "undefined" && createPortal(<SendRevisionDialog documentId={documentId} open={dialog === "send"} onClose={close}
        summary={{ textChanged: true, resolved: 0, stillOpen: view.kind === "student-turn" ? view.open : 0 }}
        post={port.send} onSent={() => { close(); setDone(t.sent); }}
        checklist={dialog === "send" && <Suspense fallback={null}><SendChecklist /></Suspense>} />, document.body)}
      {role === "teacher" && target?.documentId === documentId && port.returnForRevision &&
        <Suspense fallback={<p role="status">{t.configLoading}</p>}>
        <ReturnForRevisionDialog key={target.expectedSubmissionId} documentId={documentId} today={today} open={dialog === "return"} onClose={close}
        post={async (body) => target.expectedSubmissionId === submissionId && port.returnForRevision
          ? port.returnForRevision({ ...body, expectedSubmissionId: target.expectedSubmissionId }) : 409} onSent={() => { close(); setDone(t.returned); }} />
        </Suspense>}
      {dialog === "compare" && <SubmissionCompareDialog client={client} documentId={documentId} assignmentId={assignmentId} replayHref={replayHref} onClose={close} />}
    </section>
  );
}