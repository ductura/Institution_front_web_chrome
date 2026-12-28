"use client";

import { useCallback, useState } from "react";
import { RevisionShares } from "./RevisionShares";

import AssistantMatchSection from "../../../shared/provenance/AssistantMatchSection";
import type { MatchCall } from "../../../shared/provenance/contract";
import type { OriginRead } from "../../../shared/provenance/origin";
import ReportExclusions from "../../../shared/report-exclusions/ReportExclusions";
import type { ExclusionsPort } from "../../../shared/report-exclusions/port";
import ParagraphOrigin from "../../../shared/paragraph-origin/ParagraphOrigin";
import { readMarkedText, type TextCall, type TextState } from "../../../shared/provenance/text-read";
import EvidenceExport from "../../evidence/EvidenceExport";
import { OriginPaper } from "./OriginPaper";
import { OriginView } from "./OriginView";
import styles from "./Origin.module.css";

/**
 * The composition and the assistant match section (PIL-P1-PODUDARANJE-KARTA; P-1 rule 2.2). The section is drawn
 * after every successful read of the composition, "ready" or "empty", as in the teacher's map (marked or noMarks),
 * so a finding without a share is shown to both alike. Its heading is h2: it stands directly under the page title.
 * The composition list above already names the share, so the section does not repeat it. "Nastanak po odlomcima"
 * (NAST-POVIJEST-NASTANKA) is the teacher's own component, so the student sees the same rows of their work (PRODUCT §5
 * rule 5); like on the teacher's page it is drawn whatever the composition read gave, with its own states.
 * IZVJ-UKLONI-IZVOR-LOGIKA: the student sees the same record of items the teacher excluded from the report (read only).
 * NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" follows whatever the composition read answered: the export is the
 * student's own record and does not wait on the composition.
 * The text on paper is the answer "Nastanak po odlomcima" read, kept here, so the text is read once for both.
 */
export function OriginBody({ read, onRetry, documentId, matchCall, textCall = readMarkedText, exclusionsPort }: {
  read: OriginRead | null; onRetry: () => void; documentId: string; matchCall?: MatchCall; textCall?: TextCall; exclusionsPort?: ExclusionsPort;
}) {
  const readOk = read?.kind === "ready" || read?.kind === "empty";
  const [text, setText] = useState<TextState>({ kind: "loading" });
  const readText = useCallback<TextCall>(async (id) => {
    setText({ kind: "loading" });
    const next = await textCall(id);
    setText(next);
    return next;
  }, [textCall]);
  return <>
    <OriginView read={read} onRetry={onRetry} />
    {readOk && (text.kind === "text" || text.kind === "noRanges") && <RevisionShares documentId={documentId} revision={text.kind === "text" ? text.text.revision : undefined}/>}
    <div className={styles.desk}>
      <div className={styles.main}>
        <OriginPaper state={text} />
        <ParagraphOrigin documentId={documentId} textCall={readText} panel={false} />
        {readOk && <AssistantMatchSection documentId={documentId} call={matchCall} level={2} shareListed />}
        {readOk && <ReportExclusions documentId={documentId} port={exclusionsPort} level={2} />}
      </div>
      <div className={styles.evidence}><EvidenceExport documentId={documentId} tone="secondary" /></div>
    </div>
  </>;
}
