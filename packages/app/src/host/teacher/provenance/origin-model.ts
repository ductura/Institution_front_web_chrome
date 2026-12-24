import { pluralHr } from "../../../../../../src/lib/i18n/hr";
import { groupHr } from "../../../../../../src/lib/i18n/length-line";
import type { OriginBasis, OriginComposition, OriginKind, OriginSegment, OriginShare } from "./origin";
import { ORIGIN_KINDS } from "./origin";
import { originText as t } from "./origin-messages.hr";

const LABELS: Record<OriginKind, string> = {
  typed: t.kindTyped,
  assistant_inserted: t.kindAssistantInserted,
  assistant_match: t.kindAssistantMatch,
  imported_file: t.kindImportedFile,
  pasted_known: t.kindPastedKnown,
  pasted_unknown: t.kindPastedUnknown,
  unknown_input: t.kindUnknownInput,
};

export const kindLabel = (kind: OriginKind): string => LABELS[kind];

export const percentText = (share: Pick<OriginShare, "percent" | "codePoints">): string =>
  percentHr(share.percent, share.codePoints);

/** "Tipkano u Ducturi, 62 %"; fixed order of the closed list, never sorted by size, no colour per level. */
export function shareRows(c: OriginComposition): readonly { kind: OriginKind; label: string; value: string }[] {
  return ORIGIN_KINDS.flatMap((kind) => {
    const share = c.shares.find((s) => s.kind === kind);
    return share === undefined || share.codePoints === 0 ? [] : [{ kind, label: `${kindLabel(kind)}, ${percentText(share)}`, value: percentText(share) }];
  });
}

/**
 * A percent as the server gives it, to one decimal with a decimal comma („18,4 %”), and „manje od 1 %” for a share
 * above nothing that the server rounds to 0. The student and the teacher read the same number.
 */
export function percentHr(percent: number, characters: number): string {
  const tenth = Math.round(percent * 10) / 10;
  return tenth === 0 && characters > 0 ? t.lessThanOne : `${String(tenth).replace(".", ",")} %`;
}

/**
 * NF-NAS-6B (teacher only): „18 % svih zabilježenih unosa u radu, 1 240 od 6 900 znakova”. The basis is the server's
 * (all inputs recorded in the work, Ductus#2064 c.7501596642); without counts (a server before API 1.252.0) the share
 * keeps its basis in words only. Never a total of its own.
 */
export function shareOfBasis(share: Pick<OriginShare, "percent" | "codePoints">, basis?: OriginBasis): string {
  const words = `${percentHr(share.percent, share.codePoints)} ${t.ofBasis}`;
  return basis === undefined ? words : `${words}, ${t.ofCharacters(groupHr(share.codePoints), groupHr(basis.characters), pluralHr(basis.characters, "znaka", "znaka", "znakova"))}`;
}

/** NF-NAS-6: the legend of `shareRows` with the basis of every share (NF-NAS-6B: and its counts). */
export function teacherShareRows(c: OriginComposition): readonly { kind: OriginKind; label: string; value: string }[] {
  return ORIGIN_KINDS.flatMap((kind) => {
    const share = c.shares.find((s) => s.kind === kind);
    return share === undefined || share.codePoints === 0 ? [] : [{ kind, label: `${kindLabel(kind)}, ${shareOfBasis(share, c.basis)}`, value: shareOfBasis(share, c.basis) }];
  });
}

/** The kinds whose source Ductura did not see: a paste from elsewhere and text entered without typing. */
const UNKNOWN_KINDS: readonly OriginKind[] = ["pasted_unknown", "unknown_input"];

export const unknownShares = (c: OriginComposition): readonly OriginShare[] =>
  c.shares.filter((s) => UNKNOWN_KINDS.includes(s.kind) && s.codePoints > 0);

/** The line „N % nepoznato podrijetlo”, only when there is such text. */
export function unknownLine(c: OriginComposition): string | null {
  const shares = unknownShares(c);
  if (shares.length === 0) return null;
  const sum = (of: (s: OriginShare) => number) => shares.reduce((n, s) => n + of(s), 0);
  return `${percentText({ percent: sum((s) => s.percent), codePoints: sum((s) => s.codePoints) })} ${t.unknownShare}`;
}

/** The rhythm cell of a segment: the gaps as the server gave them, nothing derived. Null when the rhythm is off. */
export function rhythmCell(c: OriginComposition, segment: OriginSegment): string | null {
  if (!c.rhythmRecorded) return null;
  return segment.gapsMs === undefined || segment.gapsMs.length === 0 ? t.rhythmNone : segment.gapsMs.join(" ");
}
