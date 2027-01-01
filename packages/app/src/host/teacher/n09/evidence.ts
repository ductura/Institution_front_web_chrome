import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { messagesHr } from "@/lib/i18n/messages.hr";

export type EvidenceLevel = keyof typeof messagesHr.summary.evidenceKinds | undefined;
/** One recorded level, none, or the distinct levels of a set that does not share one. */
export type Evidence = EvidenceLevel | readonly EvidenceLevel[];
/** A change shown for several recorded steps keeps their levels when they differ. */
export type LevelledChange = Pick<ReplayPlayerChange, "evidenceKind"> & { mixedEvidence?: readonly EvidenceLevel[] };

export const evidenceOf = (change: LevelledChange): Evidence => change.mixedEvidence ?? change.evidenceKind;

export function combinedEvidence(changes: readonly LevelledChange[]): Evidence {
  const levels = [...new Set(changes.flatMap(c => c.mixedEvidence ?? [c.evidenceKind]))];
  return levels.length > 1 ? levels : levels[0];
}
