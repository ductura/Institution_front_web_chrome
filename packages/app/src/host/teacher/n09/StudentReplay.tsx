"use client";

// The student's replay of their own work: the same player as the teacher's (PRODUCT §5 rule 5), over the same record and the
// same end-of-session rule (useReplay). Only the sentences addressed to the student differ, and no process summary is read:
// that read is logged as the teacher's look, so the student's player sets no paste apart by the faculty's threshold.
import { PageState } from "@ductura/ui";
import type { ReactNode } from "react";

import type { SessionMark } from "@/client/session-marks";
import { useReplay } from "@/components/replay/ReplayView";
import { messagesHr } from "@/lib/i18n/messages.hr";

import type { ReplayTarget } from "./entry";
import { N09Player } from "./ReplayPage";

const t = messagesHr.replay;

export default function StudentReplay({ documentId, session, target = null }: { documentId: string; session: SessionMark | null; target?: ReplayTarget | null }) {
  const { outcome, retry } = useReplay(documentId, session);
  let body: ReactNode;
  if (outcome.kind === "loading") body = <PageState kind="loading" label={t.loading} />;
  else if (outcome.kind === "ok") {
    const { player, sessions } = outcome;
    body = player.total === 0 && !player.entries.some((e) => e.entry === "gap")
      ? <PageState kind="empty" text={t.empty} />
      : <N09Player key={JSON.stringify([documentId, target])} target={target} player={player} sessions={sessions} intro={`${t.intro} ${t.purpose} ${t.sameView}`} />;
  } else if (outcome.kind === "unavailable") {
    body = <PageState kind="error" text={`${t.unavailable} ${t.unavailableStudent}`} retryLabel={t.retry} onRetry={retry} />;
  } else body = <PageState kind="empty" text={outcome.kind === "notFound" ? t.notFound : t.signedOut} />;
  return (
    <>
      {body}
      <p className="meta">{t.note}</p>
      <p className="meta">{t.foot}</p>
    </>
  );
}
