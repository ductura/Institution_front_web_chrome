import { useId } from "react";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { EvidenceSourceV4 } from "@/domain/forensics/evidence-segment-v2";
import { openReadingMessages as t, type OpenFact } from "./messages.hr";

type Change = Pick<ReplayPlayerChange, "kind" | "suggestion" | "restore" | "studio"> & { source: EvidenceSourceV4 };

/** Only an explicit source and inserted text at this very step support a discussion prompt. */
export function openFactOf(change: Change, edits: readonly { inserted: string }[]): OpenFact | null {
  if (change.suggestion || change.restore || change.studio) return null;
  if (change.kind !== "insert" && change.kind !== "replace") return null;
  const source = change.source;
  if (source !== "paste" && source !== "import" && source !== "ai-transfer") return null;
  if (!edits.some(edit => edit.inserted.trim().length > 0)) return null;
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
      <p id={id + "e"}><b>{t.explanations}</b></p>
      <ul aria-labelledby={id + "e"}>{explanations.map((x) => <li key={x}>{x}</li>)}</ul>
      <p>{t.order}</p>
      <p id={id + "q"}><b>{t.questions}</b></p>
      <ul aria-labelledby={id + "q"}>{questions.map((x) => <li key={x}>{x}</li>)}</ul>
    </details>
  );
}
