import type { SessionSpan } from "./model";

/** Band edges fall between two selectable steps. An unidentified interval
 * still gets a track but never a session number, marker or jump target. */
type Band = { span: SessionSpan | null; from: number; left: number; right: number };

export function railBands(steps: readonly number[], spans: readonly SessionSpan[]): Band[] {
  const bands: Band[] = [];
  let i = 0;
  for (const [from, step] of steps.entries()) {
    while (i < spans.length && spans[i]!.last < step) i++;
    const candidate = spans[i];
    const span = candidate && candidate.first <= step ? candidate : null;
    const previous = bands.at(-1);
    if (previous?.span === span) continue;
    const left = from === 0 ? 0 : (from - 0.5) / (steps.length - 1);
    if (previous) previous.right = left;
    bands.push({ span, from, left, right: 1 });
  }
  return bands;
}
