"use client";

// The student's replay of their own work: the same player as the teacher's (PRODUCT §5 rule 5), over the same record and the
// same end-of-session rule (useReplay) and faculty paste threshold. The server logs summary access only for teachers.
import { PageState } from "@ductura/ui";
import { useState, type ReactNode } from "react";

import { positionScope } from "./useReplayPosition";
import type { SessionMark } from "@/client/session-marks";
import { SessionContext } from "./made/SessionContext";
import { useReplay } from "@/components/replay/ReplayView";
import { noReplayWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";

import type { ReplayTarget } from "../../shared/replay-entry/entry";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { holdReplay, recordStateText, useReplayRecordState } from "../../shared/record-state/record-state";
import { ReplayLoading } from "./ReplayBeginning";
import { EmptyReplay } from "./EmptyReplay";
import type { ReplaySession } from "@/client/replay";
import { N09Player } from "./ReplayPage";
import { usePageShape } from "../../editor/page-format/use-page-shape";
import { useStandingSubmission, useSubmissions, type ReadSubmissions } from "./submissions";
import { stepExplanationHr } from "./step-explanation.messages.hr";
import type { Exit } from "./TopBar";
import { usePasteThreshold } from "./usePasteThreshold";

const t = messagesHr.replay;

type StudentReplayProps = { assignmentId?: string; Openings?: React.ComponentType<{ documentId: string; sessions: readonly ReplaySession[]; current: () => boolean }>; /** The student's own history of submissions; keep the function's identity while the work is the same. */ readSubmissions?: ReadSubmissions; /** The page the replay was opened from. */ exit?: Exit; /** The title of the work; the student's own name is not shown to them. */ title?: string | null; submitted?: { assignmentId: string; revision: number }; documentId: string; session: SessionMark | null; target?: ReplayTarget | null };

// Scope the summary and submission reads to the session that opened the work.
export default function StudentReplay(props: StudentReplayProps | { beforeStart: string; documentId?: never }) {
  // An assignment without a work must not start a record or submission read.
  if ("beforeStart" in props) return <EmptyReplay beforeStart={props.beforeStart} />;
  return <StudentReading key={JSON.stringify([props.documentId, props.session?.tag])} {...props} />;
}

function StudentReading({ assignmentId, Openings, documentId, title = null, session, target = null, submitted, readSubmissions, exit }: StudentReplayProps) {
  const scope = positionScope(session?.tag, "student", documentId, submitted?.revision);
  const { outcome, retry: reload, current, denyReceipt } = useReplay(documentId, session, submitted && { ...submitted, role: "student" });
  const pasteAbove = usePasteThreshold(documentId, outcome.kind === "ok", current);
  const [refresh, setRefresh] = useState(0);
  const submissions = useSubmissions(readSubmissions, documentId, outcome.kind === "ok", current, refresh);
  // R-4: after submission the student reads their explanations and writes none.
  const standing = useStandingSubmission(submissions, documentId, current, refresh);
  const closed = submitted !== undefined || standing;
  const format = usePageShape(documentId, submitted?.revision, current);
  // R-203: the student reads the same words about the state of the record as the teacher.
  const { record, retry } = useReplayRecordState(documentId, current, reload);
  const state = outcome.kind === "signedOut" ? null : recordStateText(record);
  const hasPlayer = outcome.kind === "ok" && (outcome.player.total > 0 || outcome.player.entries.some((e) => e.entry === "gap"));
  let body: ReactNode;
  // R-203: neither the first page nor the player may flash before an unreadable verdict.
  if ((outcome.kind === "loading" || outcome.kind === "ok") && record === undefined) body = <ReplayLoading label={t.loading} />;
  else if ((outcome.kind === "loading" || outcome.kind === "ok") && record === null) body = <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={retry} />;
  else if (outcome.kind === "loading") body = <ReplayLoading label={t.loading} beginning={outcome.beginning} checking={outcome.checking} {...(format && { format })} />;
  else if (outcome.kind === "ok") {
    const { player, sessions } = outcome;
    const openings = Openings && <Openings key={JSON.stringify(["openings", documentId, scope])} documentId={documentId} sessions={sessions} current={current} />;
    body = !hasPlayer
      ? <><EmptyReplay {...(format && { format })} />{openings}</>
      : <>{closed && <p className="meta">{stepExplanationHr.closed}</p>}<SessionContext key={JSON.stringify([documentId, scope])} documentId={documentId} sessions={sessions} own={!closed} closed={closed} current={current} onConflict={() => setRefresh(n => n + 1)}
            later={player.entries.some(e => e.entry === "gap" && e.gap === "starts_later")}>
            <N09Player recordNotice={state} openings={openings}
              practiceCurrent={submitted && session ? current : undefined}
              documentId={documentId} replayCurrent={current} denyReceipt={denyReceipt} currentWork={assignmentId ? { target: { role: "student", assignmentId, documentId }, current } : undefined} key={JSON.stringify([documentId, target, scope, player.total])} positionKey={scope} positionSession={session} target={target} player={player} sessions={sessions} pasteAbove={pasteAbove} submitted={submitted?.revision ?? null} submissions={submissions} format={format} work={title} exit={exit} perspective="student" />
          </SessionContext></>;
  } else if (outcome.kind === "unavailable" || outcome.kind === "damaged") {
    body = <PageState kind="error" text={`${noReplayWords(outcome, t.unavailable)} ${t.unavailableStudent}`} retryLabel={t.retry} onRetry={retry} />;
  } else body = <PageState kind="empty" text={outcome.kind === "notFound" ? t.notFound : t.signedOut} />;
  return (
    <>
      {state && <p role="status" data-record-state="">{state}</p>}
      {holdReplay(record, outcome) ? null : body}
      <p className="meta">{t.foot}</p>
      {outcome.kind !== "ok" && <RecordLimits />}
    </>
  );
}
