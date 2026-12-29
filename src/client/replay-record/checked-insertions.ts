import type { ParagraphHistoryEntry, ReplayPlayer, ReplayPlayerChange, ReplayRecord } from "./replay-player";
import type { SubmissionReceipt } from "../submission";
import { parseEditSteps } from "@/domain/document/edit-step";
import type { EvidenceSegmentV2 } from "@/domain/forensics/evidence-segment-v2";

export type ReceiptPin = {
  readonly payloadDigestSha256: string;
  readonly payload: Pick<SubmissionReceipt["payload"],
    "submissionId" | "documentId" | "assignmentId" | "revision" | "artifactSha256" | "evidenceHeadSegmentHash" | "evidenceRecord">;
};

// The caller retains these three values together from one authorised, verified
// submission read. This projection neither verifies signatures nor grants access.
type CheckedReplay = { receipt: ReceiptPin; record: ReplayRecord; player: ReplayPlayer };
type Player = Extract<ReplayPlayer, { ok: true }>;
export type Insertion = { readonly step: number; readonly source: "editor" | "paste"; readonly characters: number };
export type InsertionRequest = { readonly receipt: ReceiptPin; accept(items: readonly Insertion[]): void };
const hash = /^[a-f0-9]{64}$/;
function id(value: string) {
  return typeof value === "string" && /^[a-zA-Z0-9_:-]{1,160}$/.test(value);
}

export function sameSubmission(current: ReceiptPin, receipt: ReceiptPin) {
  const a = current.payload;
  const b = receipt.payload;
  return hash.test(current.payloadDigestSha256) && current.payloadDigestSha256 === receipt.payloadDigestSha256 &&
    a.evidenceRecord === "continuous" && b.evidenceRecord === "continuous" &&
    id(a.submissionId) && a.submissionId === b.submissionId &&
    id(a.documentId) && a.documentId === b.documentId &&
    id(a.assignmentId) && a.assignmentId === b.assignmentId &&
    hash.test(a.artifactSha256) && a.artifactSha256 === b.artifactSha256 &&
    typeof a.evidenceHeadSegmentHash === "string" && hash.test(a.evidenceHeadSegmentHash) &&
    a.evidenceHeadSegmentHash === b.evidenceHeadSegmentHash && a.revision === b.revision && Number.isSafeInteger(a.revision) && a.revision > 0;
}

// Read each relevant paragraph once, including corroboration after the fourth fact.
function historyAt(player: Player) {
  const blocks = new Map<string, Map<number, ParagraphHistoryEntry | null>>();
  return (id: string, index: number) => {
    let history = blocks.get(id);
    if (!history) {
      history = new Map();
      for (const h of player.paragraphHistory(id)) {
        if (h.entry === "change") history.set(h.index, history.has(h.index) ? null : h);
      }
      blocks.set(id, history);
    }
    return history.get(index);
  };
}

// Keep only literal text insertions corroborated by the replayed paragraph.
// A visible delta alone can conceal a replacement with a shared prefix.
function count(history: ReturnType<typeof historyAt>, change: ReplayPlayerChange, segment: EvidenceSegmentV2, event: EvidenceSegmentV2["events"][number]) {
  if (change.kind !== "insert" || change.evidenceKind !== "observed" || change.blockIds.length !== 1) return null;
  const parsed = parseEditSteps(segment.captureContext.transactionFormat, event.steps);
  const step = parsed.ok ? parsed.steps[0] : null;
  if (step?.stepType !== "replace" || step.from !== step.to || step.structure || step.slice?.content.length !== 1) return null;
  const node = step.slice.content[0];
  if (node?.type !== "text" || !("text" in node) || typeof node.text !== "string" || !node.text) return null;
  const h = history(change.blockIds[0]!, change.index);
  if (h?.entry !== "change" || h.kind !== "insert" || h.source !== event.source ||
      h.removed !== "" || h.inserted !== node.text || h.cells || h.footnotes) return "mismatch";
  // Same boundary as OpenReading. A recorded restore or suggestion and an
  // insertion containing only spaces cannot establish a discussion prompt.
  if (change.restore || change.suggestion || change.studio || !node.text.trim()) return null;
  return [...node.text].length;
}

/** At most four, in record order, for either role. */
export function checkedInsertions(current: ReceiptPin | null, checked: CheckedReplay | null): readonly Insertion[] {
  try {
    if (!current || !checked || !sameSubmission(current, checked.receipt)) return [];
    const { record, player } = checked;
    if (!player.ok || player.end !== "complete" || player.entries.length !== player.total || !player.total) return [];
    const { documentId, revision, artifactSha256, evidenceHeadSegmentHash } = current.payload;
    if (!record.head || evidenceHeadSegmentHash !== record.head.segmentHash ||
        revision !== record.head.segmentCount || revision !== record.segments.length) return [];
    const facts: Insertion[] = [];
    const history = historyAt(player);
    let cursor = 0;
    for (const [segment, text] of record.segments.entries()) {
      const part = JSON.parse(text) as EvidenceSegmentV2;
      if (part.documentId !== documentId || (segment === revision - 1 && part.finalDocumentHash !== artifactSha256)) return [];
      for (const event of part.events) {
        const { source } = event;
        for (let offset = 0; offset < event.steps.length; offset++) {
          const entry = player.entries[cursor++];
          if (entry?.entry !== "change") return [];
          const c = entry.change;
          if (c.index !== cursor || c.segment !== segment || c.sequence !== event.sequence || c.source !== source || c.stepsNotReceived) return [];
          if (event.steps.length !== 1 || (source !== "editor" && source !== "paste")) continue;
          const characters = count(history, c, part, event);
          if (characters === "mismatch") return [];
          if (!characters || facts.length === 4 || cursor > 999999999) continue;
          if (!player.documentBefore(cursor) || !player.documentAt(cursor)) continue;
          facts.push({ step: cursor, source, characters });
        }
      }
    }
    return cursor === player.total ? facts : [];
  } catch {
    return [];
  }
}
