import type { Segment } from "./read";

export type Piece = { readonly text: string; readonly codes: readonly string[] };

/** A line cut where a marked passage begins or ends, each piece with the codes that lie over it in the order given. */
export function piecesOf(line: string, segments: readonly Pick<Segment, "start" | "end" | "codeId">[]): readonly Piece[] {
  const inside = segments.map((s) => ({ codeId: s.codeId, start: Math.max(0, s.start), end: Math.min(line.length, s.end) })).filter((s) => s.end > s.start);
  const cuts = [...new Set([0, line.length, ...inside.flatMap((s) => [s.start, s.end])])].sort((a, b) => a - b);
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i]!;
    return { text: line.slice(start, end), codes: [...new Set(inside.filter((s) => s.start <= start && s.end >= end).map((s) => s.codeId))] };
  });
}
