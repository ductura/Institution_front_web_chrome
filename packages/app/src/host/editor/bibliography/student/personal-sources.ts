import { assignmentWithoutTeams, absentFromSourceRegister } from "@/client/source-notebook";
import { openWork } from "@/client/evidence-ingest";
import type { EditBoundary } from "@/components/editor/isolated-edit";
import { canonicalizeJcs } from "../../../../../../editor-core/src/document/forensics/jcs";
import { verifyWorkOpening } from "../../../../../../editor-core/src/serverSync/work-opening";
import type { BibSource } from "./bibliography-model";

// An entry in a text document need not have an entry in the student's separate source register.
// Both notes and proofs require that parent row. Only the complete v5 list includes every row,
// including teacher recommendations and incomplete entries. It says nothing about a teammate's rows.
export async function personalSources(assignmentId: string, documentId: string, before: EditBoundary,
  kept: BibSource, dropped: BibSource): Promise<boolean> {
  try {
    const { document, revision, segmentHash } = before;
    if (!assignmentId || !documentId || revision < 1 || !segmentHash || kept.id === dropped.id ||
        (document.schemaVersion !== 4 && document.schemaVersion !== 5)) return false;
    for (const { id, raw } of [kept, dropped]) {
      const match = document.sources.filter(item => item.id === id);
      if (match.length !== 1 || canonicalizeJcs(match[0]) !== canonicalizeJcs(raw)) return false;
    }
    if (!await assignmentWithoutTeams(assignmentId)) return false;
    const opened = await openWork(assignmentId);
    if (opened.status !== "opened") return false;
    const { work } = opened;
    if (work.submitted || !work.lastSignedAt || work.currentRevision !== revision || work.headSegmentHash !== segmentHash ||
        work.schemaVersion !== document.schemaVersion || !work.revisionZeroHash) return false;
    const verified = await verifyWorkOpening(documentId, work, { documentId, sha256: work.revisionZeroHash });
    if (!verified || canonicalizeJcs(verified.document) !== canonicalizeJcs(document)) return false;
    return await absentFromSourceRegister(assignmentId, kept.id, dropped.id);
  } catch {
    return false;
  }
}
