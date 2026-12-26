"use client";

// PODUDARNOST (D-260): /student/radni-prostor/<assignmentId>/podudarnost. The work's document is found as on the other
// student pages (useWorkDocument), before the submission too; the report itself is the page both roles share.
import { notFound } from "next/navigation";
import { useCallback } from "react";

import { goToSignIn } from "../../../../../../src/client/api.ts";
import { assignmentIdOf } from "../../../../../../src/components/editor/EditorPage.read.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { hostText } from "../../../text";
import { useHost } from "../../context";
import { similarityMessages as text } from "../../shared/similarity/messages.hr";
import SimilarityPage, { SimilarityFrame } from "../../similarity/SimilarityPage";
import type { SimilarityPort } from "../../shared/similarity/port";
import { ListSkeleton } from "../../states/ListSkeleton";
import { studentHostHr as t } from "../i18n/messages.hr.ts";
import look from "../look/look.module.css";
import { useWorkDocument } from "../other";
import { workPagePath, workPath } from "../other/work-pages";

export default function StudentSimilarityPage({ assignmentId: raw, port }: { assignmentId: string; port?: SimilarityPort }) {
  const { base } = useHost();
  const work = useWorkDocument(raw, "podudarnost");
  const id = assignmentIdOf(raw);
  const here = id === null ? "" : appHref(base, workPagePath(id, "podudarnost"));
  const signedOut = useCallback(() => goToSignIn(here), [here]);
  if (work?.kind === "notFound") notFound();
  const back = id === null ? null : appHref(base, workPath(id));
  if (work?.kind === "document" && back !== null) {
    return <SimilarityPage key={work.documentId} documentId={work.documentId} workHref={back} role="student" onSignedOut={signedOut} port={port} />;
  }
  return <SimilarityFrame backHref={back}>{
    work === null ? <div className={look.state}><ListSkeleton label={hostText.loading} /></div>
      : <p role={work.kind === "unavailable" ? "alert" : "status"} className={look.state}>
        {work.kind === "invalid" ? t.replay.invalid : work.kind === "notStarted" ? t.replay.notStarted : text.unavailable}</p>
  }</SimilarityFrame>;
}
