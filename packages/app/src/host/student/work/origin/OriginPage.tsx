"use client";

// PIL-P1-SASTAV-STUDENT: /student/radni-prostor/<assignmentId>/podrijetlo-teksta, the student's view of the composition of their own work
// (P-1 rule 2.2: student and teacher see the same). The work's document is found as on the other student pages
// (useWorkDocument): submitted work uses the signed receipt and a draft uses the student's own works list.
import { notFound } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { appHref } from "../../../../../../../src/components/index.ts";
import { assignmentIdOf } from "../../../../../../../src/components/editor/EditorPage.read.ts";
import { goToSignIn } from "../../../../../../../src/client/api.ts";
import { messagesHr as t } from "../../../../../../../src/lib/i18n/messages.hr.ts";

import type { OriginRead } from "../../../shared/provenance/origin";
import type { MatchCall } from "../../../shared/provenance/contract";
import { originText } from "../../../shared/provenance/origin-messages.hr";
import { hostText } from "../../../../text";
import { useHost } from "../../../context";
import { ListSkeleton } from "../../../states/ListSkeleton";
import { LoadAlert } from "../../../states/States";
import { LookPage } from "../../look/Look";
import look from "../../look/look.module.css";
import { useWorkDocument } from "../../other";
import { workPagePath } from "../../other/work-pages";
import { OriginBody } from "./OriginBody";
import { readOrigin, type OriginReadCall } from "./read";

export default function OriginPage({ assignmentId: raw, call = readOrigin, matchCall }: { assignmentId: string; call?: OriginReadCall; matchCall?: MatchCall }) {
  const { base } = useHost();
  const [attempt, setAttempt] = useState(0);
  const work = useWorkDocument(raw, "podrijetlo-teksta", attempt);
  const [read, setRead] = useState<OriginRead | null>(null);
  const documentId = work?.kind === "document" ? work.documentId : null;
  useEffect(() => {
    if (documentId === null) return;
    let live = true;
    setRead(null);
    void call(documentId).then((answer) => { if (live) setRead(answer); });
    return () => { live = false; };
  }, [call, documentId, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (work?.kind === "notFound" || read?.kind === "notFound") notFound();
  const id = assignmentIdOf(raw);
  const here = id === null ? "" : appHref(base, workPagePath(id, "podrijetlo-teksta"));
  if (read?.kind === "signedOut") goToSignIn(here);
  const back = id === null ? undefined : { href: appHref(base, `/student/radni-prostor/${encodeURIComponent(id)}`), label: t.replay.backToWork, inBar: true } as const;

  let body: ReactNode;
  if (work === null || (work.kind === "document" && (read === null || read.kind === "signedOut"))) {
    body = <div className={look.state}><ListSkeleton label={hostText.loading} /></div>;
  } else if (work.kind === "invalid") {
    body = <p role="status" className={look.state}>{t.replay.invalid}</p>;
  } else if (work.kind === "notStarted") {
    body = <p role="status" className={look.state}>{t.replay.notStarted}</p>;
  } else if (work.kind === "unavailable") {
    body = <div className={look.state}><LoadAlert body={originText.unavailable} retry={{ label: originText.retry, onRetry: retry }} /></div>;
  } else if (work.kind !== "document") {
    body = <p role="alert" className={look.state}>{originText.unavailable}</p>;
  } else {
    body = <OriginBody read={read} onRetry={retry} documentId={work.documentId} matchCall={matchCall} />;
  }
  return <LookPage title={originText.title} back={back}>{body}</LookPage>;
}
