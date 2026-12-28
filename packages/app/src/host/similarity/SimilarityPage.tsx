"use client";

// /nastavnik/rad/<id>/podudarnost and /student/radni-prostor/<assignmentId>/podudarnost: one page for both, so both see the same report.
// It stands beside shared/, like settings/ and slides/, because its frame is the student's look.
import type { ReactNode } from "react";

import { LookPage } from "../student/look/Look";
import { similarityMessages as t } from "../shared/similarity/messages.hr";
import { similarityPort, type SimilarityPort } from "../shared/similarity/port";
import SimilarityCheck from "../shared/similarity/SimilarityCheck";

export function SimilarityFrame({ backHref, children }: { backHref: string | null; children: ReactNode }) {
  return <LookPage title={t.title} back={backHref === null ? undefined : { href: backHref, label: t.back }}>{children}</LookPage>;
}

export default function SimilarityPage({ documentId, workHref, role, onSignedOut, port = similarityPort }: {
  documentId: string; workHref: string; role: "student" | "teacher"; onSignedOut?: () => void; port?: SimilarityPort;
}) {
  return <SimilarityFrame backHref={workHref}><SimilarityCheck key={documentId} port={port} documentId={documentId} role={role} onSignedOut={onSignedOut} /></SimilarityFrame>;
}
