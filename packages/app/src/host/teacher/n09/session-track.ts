import type { SessionSpan } from "./model";
import type { SessionPiece } from "./video";

export type Clip = { start: number; end: number; label: string; kind: SessionPiece["kind"] | "step" };
export type Row = { span: SessionSpan; clips: Clip[]; sizes: Map<number, number> };

/** Positions refer to recorded changes. Never split one atomic insertion into synthetic events. */
export function sessionRow(span: SessionSpan, pieces: readonly SessionPiece[], large: ReadonlySet<number>): Row {
  const clips: Clip[] = [];
  const sizes = new Map<number, number>();
  for (const piece of pieces) {
    if (piece.kind === "gap") {
      clips.push({ start: piece.first, end: piece.first, label: "Praznina u zapisu", kind: "gap" });
      continue;
    }
    let offset = 0;
    for (const [index, end] of piece.ends) {
      sizes.set(index, (sizes.get(index) ?? 0) + end - offset);
      const label = piece.kind === "studio" ? "Iz Studija" : large.has(index) && piece.kind === "paste" ? "Zalijepljeni tekst" :
        piece.text.slice(offset, Math.min(end, offset + 96));
      clips.push({ start: index, end: index, label, kind: piece.kind });
      offset = end;
    }
  }
  return { span, clips, sizes };
}

/** Keep seek targets within the selected session, even on very long records. */
export function trackWindow(span: SessionSpan, current: number, level: number) {
  const size = level === 3 ? 8 : level === 2 ? 120 : span.last - span.first + 1;
  const at = Math.min(span.last, Math.max(current, span.first));
  const first = span.first + Math.floor((at - span.first) / size) * size;
  return { first, last: Math.min(span.last, first + size - 1) };
}

export function clipBars(row: Row, first: number, last: number, limit: number): Clip[] {
  const result: Clip[] = [];
  const size = Math.ceil((last - first + 1) / limit);
  let next = 0, high = row.clips.length;
  while (next < high) {
    const mid = Math.floor((next + high) / 2);
    if (row.clips[mid]!.start < first) next = mid + 1;
    else high = mid;
  }
  for (let start = first; start <= last; start += size) {
    const end = Math.min(last, start + size - 1);
    const clip = row.clips[next];
    const hit = clip && clip.start <= end ? clip : null;
    let label = "";
    while (next < row.clips.length && row.clips[next]!.start <= end) {
      const part = row.clips[next++]!;
      if (part.kind !== hit?.kind || label.length >= 96) break;
      label += part.label;
      if (part.kind === "gap" || part.kind === "paste" || part.kind === "studio") break;
    }
    while (next < row.clips.length && row.clips[next]!.start <= end) next++;
    result.push({ start, end, label: label.slice(0, 96).trim(), kind: hit?.kind ?? "step" });
  }
  return result;
}
