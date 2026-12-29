import type { ChapterRow, Stretch } from "../chapter-tracks";
import { LOOK_KINDS, type LookKind } from "../kinds";
import type { SessionSpan } from "../model";

export type PhaseSource = {
  spans: readonly SessionSpan[];
  kinds: ReadonlyMap<number, LookKind>;
};

type Row = { chapter: Pick<ChapterRow, "kind" | "steps" | "stretches"> };
type Phase = Stretch & { session: number };

// Changes have no individual timestamp. A phase here is only a consecutive
// run of one displayed kind in one session and one final chapter. Never use
// session notes or infer what the writer intended to do.
export function chapterPhases(row: Row, rows: readonly Row[], { spans, kinds }: PhaseSource): Phase[] {
  const { kind, steps, stretches } = row.chapter;
  if (kind !== "chapter" || !steps.length || !rows.includes(row)) return [];
  const elsewhere = new Set<number>();
  for (const other of rows) if (other !== row) for (const step of other.chapter.steps) elsewhere.add(step);
  if (spans.some((s, i) => !Number.isSafeInteger(s.number) || s.number < 1 ||
    !Number.isSafeInteger(s.first) || !Number.isSafeInteger(s.last) || s.first > s.last ||
    s.first <= (spans[i - 1]?.last ?? 0))) return [];

  const phases: Phase[] = [];
  let session = 0, index = 0;
  for (const run of stretches) {
    if (!LOOK_KINDS.includes(run.kind) || run.first > run.last) return [];
    for (let step = run.first; step <= run.last; step++) {
      if (steps[index++] !== step) return [];
      while (spans[session] && spans[session]!.last < step) session++;
      const span = spans[session];
      // The row may have used a fallback kind or no session for this change.
      if (!span || span.first > step || kinds.get(step) !== run.kind || elsewhere.has(step)) continue;
      const previous = phases.at(-1);
      if (step > run.first && step > span.first && previous?.last === step - 1) {
        phases[phases.length - 1] = { ...previous, last: step };
      } else phases.push({ first: step, last: step, kind: run.kind, session: span.number });
    }
  }
  return index === steps.length ? phases : [];
}
