"use client";

// PIL-P1-SASTAV-STUDENT: /student/radni-prostor/<assignmentId>/podrijetlo-teksta, the student's view of the composition of their own work
// (P-1 rule 2.2: student and teacher see the same). The work's document is found as on the other student pages
// (useWorkDocument): a submitted work names it in the signed receipt; a work in progress reads as unavailable.
import { notFound } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";

import { Card, PageFrame } from "@ductura/ui";

import { appHref } from "../../../../../../../src/components/index.ts";
import { assignmentIdOf } from "../../../../../../../src/components/editor/EditorPage.read.ts";
import { goToSignIn } from "../../../../../../../src/client/api.ts";
import { messagesHr as t } from "../../../../../../../src/lib/i18n/messages.hr.ts";

import type { OriginRead } from "../../../teacher/provenance/origin";
import type { MatchCall } from "../../../teacher/provenance/contract";
import { originText } from "../../../teacher/provenance/origin-messages.hr";
import { hostText } from "../../../../text";
import { useHost } from "../../../context";
import { useWorkDocument } from "../../other";
import { workPagePath } from "../../other/work-pages";
import { OriginBody } from "./OriginBody";
import { readOrigin, type OriginReadCall } from "./read";

export default function OriginPage({ assignmentId: raw, call = readOrigin, matchCall }: { assignmentId: string; call?: OriginReadCall; matchCall?: MatchCall }) {
  const { base } = useHost();
  const work = useWorkDocument(raw, "podrijetlo-teksta");
  const [read, setRead] = useState<OriginRead | null>(null);
  const [attempt, setAttempt] = useState(0);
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
  const back = id === null ? undefined : { href: appHref(base, `/student/radni-prostor/${encodeURIComponent(id)}`), label: t.replay.backToWork };

  let body: ReactNode;
  if (work === null || (work.kind === "document" && (read === null || read.kind === "signedOut"))) {
    body = <Card level={2} title={originText.compositionHeading}><p role="status">{hostText.loading}</p></Card>;
  } else if (work.kind === "invalid") {
    body = <Card level={2} title={originText.compositionHeading}><p role="status">{t.replay.invalid}</p></Card>;
  } else if (work.kind === "notStarted") {
    body = <Card level={2} title={originText.compositionHeading}><p role="status">{t.replay.notStarted}</p></Card>;
  } else if (work.kind !== "document") {
    body = <Card level={2} title={originText.compositionHeading}><p role="alert">{originText.unavailable}</p></Card>;
  } else {
    body = <OriginBody read={read} onRetry={retry} documentId={work.documentId} matchCall={matchCall} />;
  }
  return <section className="page" data-role="student"><PageFrame title={originText.title} back={back}>{body}</PageFrame></section>;
}

