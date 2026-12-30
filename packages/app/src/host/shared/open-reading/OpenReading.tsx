import { useId } from "react";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import { openReadingMessages as t, type OpenFact } from "./messages.hr";

type Change = Pick<ReplayPlayerChange, "kind" | "suggestion" | "restore" | "studio"> & { source: EvidenceSourceV4 };

type Edit = { inserted: string; removed: string };

// A split or join can move a suffix across block histories. In a multi-block change,
// require at least one non-space character not accounted for by all removals together.
function addsText(edits: readonly Edit[]): boolean {
  if (edits.length === 1) return edits[0]!.inserted.trim().length > 0;
  const removed = new Map<string, number>();
  for (const edit of edits) {
    for (const char of edit.removed) removed.set(char, (removed.get(char) ?? 0) + 1);
  }
  for (const edit of edits) {
    for (const char of edit.inserted) {
      if (!char.trim()) continue;
      const count = removed.get(char);
      if (!count) return true;
      removed.set(char, count - 1);
    }
  }
  return false;
}

/** Only an explicit source and inserted text at this very step support a discussion prompt. */
export function openFactOf(change: Change, edits: readonly Edit[]): OpenFact | null {
  if (change.suggestion || change.restore || change.studio) return null;
  if (change.kind !== "insert" && change.kind !== "replace") return null;
  const source = change.source;
  if (source !== "paste" && source !== "import" && source !== "ai-transfer") return null;
  if (!addsText(edits)) return null;
  return source === "ai-transfer" ? "assistant" : source;
}

/** R-119: the same words for the student and the teacher; no weight, no count and no conclusion. */
export function OpenReading({ fact, className }: { fact: OpenFact; className?: string | undefined }) {
  const id = useId();
  const { limit, explanations, questions } = t.facts[fact];
  return (
    <details className={className} data-open-reading="">
      <summary>{t.title}</summary>
      <p>{limit}</p>
      <p>{t.scope}</p>
      <p id={id + "e"}><b>{t.explanations}</b></p>
      <ul aria-labelledby={id + "e"}>{explanations.map((x) => <li key={x}>{x}</li>)}</ul>
      <p>{t.order}</p>
      <p>{t.guidance}</p>
      <p id={id + "q"}><b>{t.questions}</b></p>
      <ul aria-labelledby={id + "q"}>{questions.map((x) => <li key={x}>{x}</li>)}</ul>
    </details>
  );
}
