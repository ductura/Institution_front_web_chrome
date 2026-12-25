"use client";

// The student's replay of their own work: the same player as the teacher's (PRODUCT §5 rule 5), over the same record and the
// same end-of-session rule (useReplay) and faculty paste threshold. The server logs summary access only for teachers.
import { PageState } from "@ductura/ui";
import type { ReactNode } from "react";

import { positionScope } from "./useReplayPosition";
import type { SessionMark } from "@/client/session-marks";
import { useReplay } from "@/components/replay/ReplayView";
import { messagesHr } from "@/lib/i18n/messages.hr";

import type { ReplayTarget } from "../../shared/replay-entry/entry";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { ReplayLoading } from "./ReplayBeginning";
import { N09Player } from "./ReplayPage";
import { useWorkPageFormat } from "../../editor/page-format/use-work-page-format";
import { CommentThreads } from "./CommentThreads";
import { SessionNotes } from "./SessionNotes";
import { Story } from "./Story";
import { useSubmissions, type ReadSubmissions } from "./submissions";
import type { Exit } from "./TopBar";
import { usePasteThreshold } from "./usePasteThreshold";

const t = messagesHr.replay;

export default function StudentReplay({ documentId, title = null, session, target = null, submitted, readSubmissions, assignmentId, exit }: { /** The work's assignment, whose format rules the page follows. */ assignmentId?: string; /** The student's own history of submissions; keep the function's identity while the work is the same. */ readSubmissions?: ReadSubmissions; /** The page the replay was opened from. */ exit?: Exit; /** The title of the work; the student's own name is not shown to them. */ title?: string | null; submitted?: { assignmentId: string; revision: number }; documentId: string; session: SessionMark | null; target?: ReplayTarget | null }) {
  const scope = positionScope(session?.tag, "student", documentId, submitted?.revision);
  const { outcome, retry, current } = useReplay(documentId, session, submitted && { ...submitted, role: "student" });
  const pasteAbove = usePasteThreshold(documentId, outcome.kind === "ok", current);
  const submissions = useSubmissions(readSubmissions, documentId, outcome.kind === "ok", current);
  const { format } = useWorkPageFormat(submitted?.assignmentId ?? assignmentId, null);
  let body: ReactNode;
  if (outcome.kind === "loading") body = <ReplayLoading label={t.loading} beginning={outcome.beginning} format={format} />;
  else if (outcome.kind === "ok") {
    const { player, sessions } = outcome;
    body = player.total === 0 && !player.entries.some((e) => e.entry === "gap")
      ? <PageState kind="empty" text={t.empty} />
      : <N09Player key={JSON.stringify([documentId, target, scope, player.total])} positionKey={scope} positionSession={session} target={target} player={player} sessions={sessions} pasteAbove={pasteAbove} submitted={submitted?.revision ?? null} submissions={submissions} format={format} work={title} exit={exit} intro={`${t.intro} ${t.purpose} ${t.sameView}`} />;
  } else if (outcome.kind === "unavailable") {
    body = <PageState kind="error" text={`${t.unavailable} ${t.unavailableStudent}`} retryLabel={t.retry} onRetry={retry} />;
  } else body = <PageState kind="empty" text={outcome.kind === "notFound" ? t.notFound : t.signedOut} />;
  return (
    <>
      {outcome.kind === "ok" ? <SessionNotes documentId={documentId} sessions={outcome.sessions} own><CommentThreads documentId={documentId} current={current}>{body}</CommentThreads></SessionNotes> : body}
      <p className="meta">{t.foot}</p>
      {outcome.kind === "ok" && outcome.player.total > 0 && <Story player={outcome.player} sessions={outcome.sessions} work={title} />}
      <RecordLimits />
    </>
  );
}
