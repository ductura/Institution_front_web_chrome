import type { ReplayPlayerChange, ReplayPlayerEntry } from "@/client/replay-record/replay-player";
import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import type { SubmissionEvent, Submissions } from "../submissions";

// A submission may share an index with a change, but never its source.
type Moment =
  | { kind: "text" | "import" | "suggestion"; index: number; evidence: ReplayPlayerChange["evidenceKind"] }
  | { kind: "first" | "submission"; index: number; evidence?: never };

// V4 extends the older source union still declared by ReplayPlayerChange.
const imported = (source: EvidenceSourceV4) => source === "import";

export function milestones(
  entries: readonly ReplayPlayerEntry[], texts: ReadonlyMap<number, { inserted: string }>,
  sent: Submissions, submissions: readonly SubmissionEvent[], emptyStart: boolean,
): Moment[] {
  const events: Moment[] = [];
  let firstPossible = emptyStart, sawImport = false, sawSuggestion = false;
  for (const entry of entries) {
    if (entry.entry === "gap") { firstPossible = false; continue; }
    const { index, source, studio, suggestion, evidenceKind: evidence } = entry.change;
    // Earlier text may be missing, but the reported change itself is still known.
    if (entry.change.stepsNotReceived) firstPossible = false;
    if (firstPossible && texts.get(index)?.inserted.trim()) {
      events.push({ kind: "text", index, evidence });
      firstPossible = false;
    }
    if (!sawImport && imported(source) && !studio) {
      events.push({ kind: "import", index, evidence });
      sawImport = true;
    }
    if (!sawSuggestion && suggestion?.authorRole === "teacher") {
      events.push({ kind: "suggestion", index, evidence });
      sawSuggestion = true;
    }
  }
  // With no history, the single pinned marker names a revision, not an attempt.
  // Even the last observed submission may still be returned for another round.
  const first = submissions.find((e) => e.kind === "submission" && e.attempt === 1);
  const knownFirst = first && !submissions.some((e) => e.kind === "withdrawal" && e.submissionId === first.submissionId);
  let latest = 0;
  for (const [index, attempt] of sent) {
    if (knownFirst && attempt === 1) events.push({ kind: "first", index });
    else latest = Math.max(latest, index);
  }
  if (latest) events.push({ kind: "submission", index: latest });
  return events.sort((a, b) => a.index - b.index);
}
