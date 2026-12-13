"use client";

import AssistantMatchSection from "../../../teacher/provenance/AssistantMatchSection";
import type { MatchCall } from "../../../teacher/provenance/contract";
import type { OriginRead } from "../../../teacher/provenance/origin";
import ParagraphOrigin from "../../../teacher/paragraph-origin/ParagraphOrigin";
import type { TextCall } from "../../../teacher/provenance/text-read";
import EvidenceExport from "../../evidence/EvidenceExport";
import { OriginView } from "./OriginView";

/**
 * The composition and the assistant match section (PIL-P1-PODUDARANJE-KARTA; P-1 rule 2.2). The section is drawn
 * after every successful read of the composition, "ready" or "empty", as in the teacher's map (marked or noMarks),
 * so a finding without a share is shown to both alike. Its heading is h2: it stands directly under the page title.
 * The composition list above already names the share, so the section does not repeat it. "Nastanak po odlomcima"
 * (NAST-POVIJEST-NASTANKA) is the teacher's own component, so the student sees the same rows of their work (PRODUCT §5
 * rule 5); like on the teacher's page it is drawn whatever the composition read gave, with its own states.
 * NF-S-EVID-IZVOZ-WEB: "Preuzmi svoju evidenciju" follows whatever the composition read answered: the export is the
 * student's own record and does not wait on the composition.
 */
export function OriginBody({ read, onRetry, documentId, matchCall, textCall }: {
  read: OriginRead | null; onRetry: () => void; documentId: string; matchCall?: MatchCall; textCall?: TextCall;
}) {
  const readOk = read?.kind === "ready" || read?.kind === "empty";
  return <>
    <OriginView read={read} onRetry={onRetry} />
    {readOk && <AssistantMatchSection documentId={documentId} call={matchCall} level={2} shareListed panel />}
    <ParagraphOrigin documentId={documentId} textCall={textCall} />
    <EvidenceExport documentId={documentId} />
  </>;
}
